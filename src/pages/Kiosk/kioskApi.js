import { API_URL, INVENTORY_API_URL } from '../../config';

/**
 * Everything the kiosk asks. A signed-in kiosk talks ONLY to the TryOn2Buy backend: it lists the shop's
 * pieces from Inventory's service door, makes the try-on on our own pipeline, and has Inventory check and
 * count the shop's monthly allowance. The screen holds no Inventory secret and never asks for a number.
 */

let kioskToken = null;
/** Set by the kiosk once it is signed in; every call below then goes through our backend. */
export const setKioskToken = (t) => { kioskToken = t || null; };
const requestIds = new Map();   // pick key -> requestId, kept until that look is in (a retry never runs twice)


const enc = encodeURIComponent;

/** Dress types the try-on can dress somebody in. Anything else (a dupatta on its own, palazzos) is left off the screen. */
export const TRY_ON_TYPES = ['saree', 'lehenga', 'lehanga', 'anarkali', 'kurti', 'kurthi', 'kurta', 'sharara', 'salwar suit', 'gown'];
export const isTryOnType = (t) => TRY_ON_TYPES.includes(String(t || '').trim().toLowerCase());

async function getJson(url) {
  let res;
  try { res = await fetch(url); } catch { throw new Error('offline'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(body?.message || `HTTP ${res.status}`); e.status = res.status; throw e; }
  return body?.data;
}

/** The shop's name, for the staff setup screen. */
export const shopInfo = (slug) => getJson(`${INVENTORY_API_URL}/shop/${enc(slug)}`);

/** The best photo for one colour: its own front view, else the product's lead photo. */
function photoFor(product, variantCodes) {
  const imgs = Array.isArray(product.images) ? product.images : [];
  const mine = imgs.filter(i => variantCodes.includes(i.variantCode));
  const pick = (list) => list.find(i => /_front\./i.test(i.url)) || list.find(i => i.isPrimary) || list[0];
  return (pick(mine) || pick(imgs))?.url || null;
}

/**
 * One product as the kiosk shows it: only colours that can be sold, one entry per colour (a colour in
 * three sizes is one choice here), each with its own photo. Null when nothing can be tried on.
 */
export function toPiece(p) {
  const byColour = new Map();
  for (const v of p.variants ?? []) {
    if (!v.sellable) continue;
    const name = v.colour || 'One colour';
    if (!byColour.has(name)) byColour.set(name, { colourName: v.colour || null, colourHex: v.colourHex || null, variantCodes: [] });
    byColour.get(name).variantCodes.push(v.variantCode);
  }
  const colours = [...byColour.values()].map(c => ({ ...c, variantCode: c.variantCodes[0], imageUrl: photoFor(p, c.variantCodes) }));
  const cover = photoFor(p, []) || colours[0]?.imageUrl;
  if (!colours.length || !cover) return null;
  return { productCode: p.productCode, title: p.title, dressType: p.dressType, price: p.variants?.find(v => v.sellable)?.price ?? null, imageUrl: cover, colours };
}

/** One piece from Inventory's kiosk catalogue, in the shape the screen uses. */
function fromCatalogue(p) {
  const colours = (p.colours ?? []).map(c => ({ colourName: c.name || null, colourHex: c.hex || null, variantCode: c.variantCode || null, variantCodes: c.variantCode ? [c.variantCode] : [], imageUrl: c.photo || c.garment?.front || null, price: c.price ?? null }))
    .filter(c => c.imageUrl);
  if (!colours.length) return null;
  const attrs = { ...p }; delete attrs.colours;
  return { ...attrs, productCode: p.productCode, title: p.title, dressType: p.dressType, price: p.price ?? colours[0]?.price ?? null, imageUrl: colours[0].imageUrl, colours };
}

/** A page of the shop's pieces that can be tried on, plus the filter counts on page 1. */
export async function pieces(slug, { page = 1, dressType, colour, filters = {}, limit = 24 } = {}) {
  if (kioskToken) {
    const q = new URLSearchParams({ page: String(page), pageSize: String(Math.min(limit, 48)) });
    if (dressType) q.set('dressType', dressType);
    if (colour) q.set('colour', colour);
    for (const [k, v] of Object.entries(filters)) if (v) q.set(k, v);
    const r = await ours(`/api/kiosk/catalogue?${q}`, { token: kioskToken });
    if (r.status === 0) throw new Error('offline');
    if (r.status >= 400) { const e = new Error(r.body?.message || 'The shop list could not be loaded.'); e.status = r.status; throw e; }
    const d = r.body || {};
    const items = (d.items ?? []).map(fromCatalogue).filter(Boolean);
    const total = d.total ?? items.length;
    return { items, hasMore: (d.page ?? page) * (d.pageSize ?? limit) < total, total, counts: d.counts ? { dressType: d.counts.dressTypes ?? {}, colour: d.counts.colours ?? {} } : null, facets: Array.isArray(d.facets) ? d.facets : null, version: d.version || null, ownGarment: d.settings?.ownGarment === true };
  }
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (dressType) q.set('dressType', dressType);
  if (colour) q.set('colour', colour);
  const data = await getJson(`${INVENTORY_API_URL}/shop/${enc(slug)}/products?${q}`);
  const items = (data?.products ?? []).filter(p => isTryOnType(p.dressType)).map(toPiece).filter(Boolean);
  return { items, hasMore: !!data?.hasMore, total: data?.total ?? items.length, counts: data?.counts ?? null };
}

/** Whether the shop asks for a WhatsApp number before a try-on (the tag lookup answers it). */
export async function asksForNumber(clientId, productCode) {
  if (kioskToken) return false;   // a shared screen never asks for a phone number; the QR takes the looks home
  try {
    const d = await getJson(`${INVENTORY_API_URL}/api/v1/public/tryon/${enc(clientId)}/${enc(productCode)}`);
    return d?.needsNumber === true;
  } catch { return false; }
}

async function post(url, body) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { return { status: 0, body: {} }; }
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

export async function sendCode(clientId, phone) {
  const r = await post(`${INVENTORY_API_URL}/api/v1/public/tryon/${enc(clientId)}/verify/send`, { phone });
  if (r.status === 0) throw new Error('We could not reach the shop. Please ask the staff.');
  if (r.status >= 400) throw new Error(r.body?.message || 'That did not work. Try again.');
}

export async function checkCode(clientId, phone, code) {
  const r = await post(`${INVENTORY_API_URL}/api/v1/public/tryon/${enc(clientId)}/verify/check`, { phone, code });
  if (r.status === 0) throw new Error('We could not reach the shop. Please ask the staff.');
  if (r.status >= 400) throw new Error(r.body?.message || 'That code did not match. Try again.');
  return r.body?.data?.token || null;
}

/**
 * One try-on. Resolves to an outcome the screen can act on, never throws:
 *   { ok, url } | { needsNumber } | { resting } (shop out of try-ons) | { busy } | { gone } | { offline } | { failed }
 */
export async function generate(clientId, pick, humanImageUrl, proof) {
  if (kioskToken) {
    const key = pick.own ? `${pick.key}|${humanImageUrl}` : `${pick.productCode}|${pick.variantCode ?? ''}|${humanImageUrl}`;
    if (!requestIds.has(key)) requestIds.set(key, crypto.randomUUID());
    const requestId = requestIds.get(key);
    let r = await ours('/api/kiosk/generate', { method: 'POST', token: kioskToken, body: pick.own
      ? { requestId, kind: 'own', garmentImageUrl: pick.garmentUrl, category: pick.category, humanImageUrl }
      : { requestId, productCode: pick.productCode, ...(pick.variantCode ? { variant: pick.variantCode } : {}), humanImageUrl } });
    // Already running (a retry after a drop): wait for it rather than starting another.
    for (let i = 0; r.status === 202 && i < 40; i++) {
      await new Promise(ok => setTimeout(ok, 4000));
      r = await ours(`/api/kiosk/result/${requestId}`, { token: kioskToken });
    }
    if (r.status === 0) return { offline: true };
    if (r.status === 200 && r.body?.resultImageUrl) { requestIds.delete(key); return { ok: true, url: r.body.resultImageUrl }; }
    if (r.status === 429 && r.body?.error === 'RESTING') return { resting: true };
    if (r.status === 429 || r.status === 503) return { busy: true };
    if (r.status === 404) { requestIds.delete(key); return { gone: true }; }
    if (r.status === 403 && r.body?.error === 'OWN_OFF') { requestIds.delete(key); return { ownOff: true }; }
    if (r.status === 400 && /BAD_(PHOTO|GARMENT)/.test(r.body?.error || '')) { requestIds.delete(key); return { badPhoto: r.body.error === 'BAD_GARMENT' ? 'garment' : 'person' }; }
    if (r.status === 401) return { failed: true, signedOut: true };
    requestIds.delete(key);
    return { failed: true };
  }
  const r = await post(`${INVENTORY_API_URL}/api/v1/public/tryon/${enc(clientId)}/${enc(pick.productCode)}/generate`, {
    humanImageUrl, ...(pick.variantCode ? { variant: pick.variantCode } : {}), ...(proof ? { token: proof } : {})
  });
  if (r.status === 0) return { offline: true };
  if (r.status < 300 && r.body?.data?.resultImageUrl) return { ok: true, url: r.body.data.resultImageUrl };
  if (r.status === 400 && r.body?.needsNumber) return { needsNumber: true };
  if (r.status === 429 && /used/i.test(r.body?.message ?? '')) return { resting: true };
  if (r.status === 429) return { busy: true };
  if (r.status === 404) return { gone: true };
  return { failed: true };
}

export function like(clientId, productCode, variantCode, liked, proof) {
  if (kioskToken) { ours('/api/kiosk/liked', { method: 'POST', token: kioskToken, body: { productCode, ...(variantCode ? { variant: variantCode } : {}), liked } }); return; }
  if (!proof) return;
  post(`${INVENTORY_API_URL}/api/v1/public/tryon/${enc(clientId)}/${enc(productCode)}/liked`, { token: proof, liked, ...(variantCode ? { variant: variantCode } : {}) });
}

/* ── Kiosk access: checked by the TryOn2Buy backend, never on the device ── */

async function ours(path, { method = 'GET', body, token } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch { return { status: 0, body: {} }; }
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** Is a kiosk set up for this shop code? { shop } | { missing, message } | { offline } */
export async function findKiosk(code) {
  const r = await ours(`/api/kiosk/shop/${enc(code)}`);
  if (r.status === 0) return { offline: true };
  if (r.status === 404) return { missing: true, message: r.body?.message };
  if (r.status >= 400) return { failed: true, message: r.body?.message || 'Please try again.' };
  return { shop: r.body.shop };
}

/** Staff sign-in: { token, expiresAt, shop } | { wrong, message } | { locked, message } | { missing } | { offline } */
export async function signIn(shopCode, pin) {
  const r = await ours('/api/kiosk/session', { method: 'POST', body: { shopCode, pin } });
  if (r.status === 0) return { offline: true };
  if (r.status === 200) return r.body;
  if (r.status === 423) return { locked: true, message: r.body?.message };
  if (r.status === 401) return { wrong: true, message: r.body?.message };
  if (r.status === 404) return { missing: true, message: r.body?.message };
  return { failed: true, message: r.body?.message || 'Please try again.' };
}

export async function checkStaffPin(token, pin) {
  const r = await ours('/api/kiosk/check-pin', { method: 'POST', body: { pin }, token });
  if (r.status === 0) return { offline: true };
  if (r.status === 200) return { ok: true };
  if (r.status === 423) return { locked: true, message: r.body?.message };
  if (r.status === 401 && r.body?.error === 'WRONG_PIN') return { wrong: true, message: r.body?.message };
  if (r.status === 401) return { signedOut: true };
  return { failed: true, message: r.body?.message || 'Please try again.' };
}

/** Still signed in? { ok } | { signedOut, expired } | { offline } (offline keeps the kiosk running) */
export async function kioskStillOn(token) {
  const r = await ours('/api/kiosk/me', { token });
  if (r.status === 0 || r.status >= 500) return { offline: true };
  if (r.status === 401) return { signedOut: true, expired: r.body?.error === 'KIOSK_EXPIRED' };
  return { ok: true, shop: r.body?.shop };
}

/** The shop list's version; null when it can't be read (the screen just keeps what it has). */
export async function catalogueVersion() {
  if (!kioskToken) return null;
  const r = await ours('/api/kiosk/catalogue/version', { token: kioskToken });
  return r.status === 200 ? r.body?.version || null : null;
}

export async function renewKiosk(token) {
  const r = await ours('/api/kiosk/renew', { method: 'POST', token });
  return r.status === 200 ? r.body : null;
}

/* ── The client's portal (signed in) ── */
async function portal(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method, headers: { Authorization: `Bearer ${localStorage.getItem('vendor_token') || ''}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch { return { status: 0, body: {} }; }
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
export const kioskSettings = () => portal('/api/kiosk/settings');
export const saveKioskSettings = (body) => portal('/api/kiosk/settings', 'PUT', body);
export const signOutAllKiosks = () => portal('/api/kiosk/signout-all', 'POST');
/** The one-time link from Inventory's "Shop-floor kiosk" button: { linkProof, shop } or { error }. */
export const linkKiosk = (link) => portal('/api/kiosk/link', 'POST', { link });

/** Removes the shopper's uploaded photo from our storage. Best effort: the screen is wiped either way. */
export function forgetPhoto(url) {
  if (!url) return Promise.resolve();
  return fetch(`${API_URL}/api/kiosk/forget`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: [url] }), keepalive: true
  }).then(() => undefined, () => undefined);
}
