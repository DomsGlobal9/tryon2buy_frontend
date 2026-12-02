import { API_URL, INVENTORY_API_URL } from '../../config';

/**
 * Everything the kiosk asks of the two backends. Inventory owns the shop's pieces, the shop's key and
 * the count of try-ons; TryOn2Buy only stores the shopper's photo. These are the same live calls the
 * tag fitting room (TryOnList) and the online shop use -- the kiosk adds no Inventory endpoint.
 */

const enc = encodeURIComponent;

/** Dress types the try-on can dress somebody in. Anything else (a dupatta on its own, palazzos) is left off the screen. */
export const TRY_ON_TYPES = ['saree', 'lehenga', 'anarkali', 'kurti', 'kurta', 'sharara', 'salwar suit', 'gown'];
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

/** A page of the shop's pieces that can be tried on, plus the filter counts on page 1. */
export async function pieces(slug, { page = 1, dressType, colour, limit = 24 } = {}) {
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (dressType) q.set('dressType', dressType);
  if (colour) q.set('colour', colour);
  const data = await getJson(`${INVENTORY_API_URL}/shop/${enc(slug)}/products?${q}`);
  const items = (data?.products ?? []).filter(p => isTryOnType(p.dressType)).map(toPiece).filter(Boolean);
  return { items, hasMore: !!data?.hasMore, total: data?.total ?? items.length, counts: data?.counts ?? null };
}

/** Whether the shop asks for a WhatsApp number before a try-on (the tag lookup answers it). */
export async function asksForNumber(clientId, productCode) {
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

/** Removes the shopper's uploaded photo from our storage. Best effort: the screen is wiped either way. */
export function forgetPhoto(url) {
  if (!url) return Promise.resolve();
  return fetch(`${API_URL}/api/kiosk/forget`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: [url] }), keepalive: true
  }).then(() => undefined, () => undefined);
}
