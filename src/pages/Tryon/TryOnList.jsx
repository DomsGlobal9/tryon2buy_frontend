import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ScanLine, Camera, Images, X, Heart, RefreshCw, Loader2, Check, Users, Sparkles, ArrowLeft } from 'lucide-react';
import { API_URL, INVENTORY_API_URL } from '../../config';
import { mergeRoom, fetchRoom, parseRoom, tidyRoomLists } from '../../utils/fittingRoom';
import { uploadSelfie, shrinkPicked } from '../../utils/imageUpload';
import { saveToHistory, getActiveImage } from '../../utils/imageStore';
import QrScanner from '../../components/QrScanner';
import ConfirmDialog from '../../components/ConfirmDialog';
import ShopperNumberGate, { heldShopProof, dropShopProof } from '../../components/ShopperNumberGate';
import Dialog from '../../components/ui/Dialog';
import GoldThreadHeart from '../../components/GoldThreadHeart';

/**
 * A try-on LIST (owner, 28 Oct): scan one tag, scan more, take ONE photo, and see yourself in all of
 * them, one after another.
 *
 *   - Each tag scanned -- with the "Scan next tag" camera here, or the phone's own camera, which opens
 *     this page again -- joins this shop's list on this phone (up to 10, for the day).
 *   - One list per shop: each shop pays for its own try-ons and asks for its own number. A tag from
 *     another shop opens that shop's list; this one stays.
 *   - One photo for all of them, uploaded once. Try-ons run two at a time and each shows as soon as it
 *     is ready; one that fails says so on its own card.
 *   - Hearts are saved against the shopper's proved number, so they show on the shop's Customer card,
 *     and "Show my hearts to staff" puts the codes on screen for the salesperson.
 *
 *   - FITTING ROOM (28 Dec 2026): /list?room=CODE opens the pieces a customer picked with the
 *     salesperson, already in the list. It is kept apart from the list scanned from tags. What is
 *     tried and hearted goes back to the salesperson's screen. See utils/fittingRoom.
 *
 * Nothing about the shop's own numbers (how many try-ons it has left) is ever shown here: this is the
 * customer's side. A shop that has run out just says "ask the staff" on the cards it could not do.
 */

const LIST_MAX = 10;
const AT_ONCE = 2;
const today = () => new Date().toLocaleDateString('en-CA');
const KEY = (clientId, room) => `t2b_list:${clientId}${room ? `:${room}` : ''}`;
const ROOM_KEPT_MS = 24 * 3_600_000; // a room lasts 12 hours, and may run past midnight
const keyOf = (productCode, variantCode) => `${productCode}|${variantCode ?? ''}`;

const loadList = (clientId, room) => {
  try {
    const held = JSON.parse(localStorage.getItem(KEY(clientId, room)) || 'null');
    const fresh = room ? Date.now() - (held?.at ?? 0) < ROOM_KEPT_MS : held?.day === today();
    if (held && fresh && Array.isArray(held.items)) return held;
  } catch { /* a broken list is an empty one */ }
  return { day: today(), needsNumber: false, items: [], ...(room ? { at: Date.now() } : {}) };
};
/** On opening the page nothing can be under way: a try-on cut off by a refresh is offered again, not left spinning. */
const openList = (clientId, room) => {
  const held = loadList(clientId, room);
  return { ...held, items: held.items.map(i => (i.status === 'working' ? { ...i, status: 'new' } : i)) };
};
const saveList = (clientId, room, list) => {
  try { localStorage.setItem(KEY(clientId, room), JSON.stringify(list)); } catch { /* private window: the list lives in this tab */ }
};

/** Where a tag link was opened from (?source=, e.g. label-sheet), passed on with the heart; null when absent. */
const sourceOf = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : null);

/** The shop, garment and colour a TryOn2Buy tag's QR points at, or null. */
export function parseTag(text) {
  try {
    const url = new URL(String(text).trim());
    const m = /^\/try\/([^/]+)\/([^/]+)\/?$/.exec(url.pathname);
    if (!m || m[2] === 'list') return null;
    return { clientId: decodeURIComponent(m[1]), productCode: decodeURIComponent(m[2]), variant: url.searchParams.get('variant') || null, source: sourceOf(url.searchParams.get('source')) };
  } catch { return null; }
}

async function lookUp(clientId, productCode, variant) {
  const url = `${INVENTORY_API_URL}/api/v1/public/tryon/${encodeURIComponent(clientId)}/${encodeURIComponent(productCode)}${variant ? `?variant=${encodeURIComponent(variant)}` : ''}`;
  try {
    const res = await fetch(url);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { error: body?.message || 'That tag does not match anything to try on.' };
    // An answer with no garment in it (an empty or half reply) is treated as not found, not trusted:
    // reading it as a garment crashed the page.
    if (!body?.data || typeof body.data !== 'object') return { error: 'That tag does not match anything to try on.' };
    return { garment: body.data };
  } catch {
    return { error: 'We could not reach the shop. Check your connection and try again.' };
  }
}

/** A fresh page per shop, and per fitting room: each has its own list. */
export default function TryOnListPage() {
  const { clientId, productCode } = useParams();
  const [search] = useSearchParams();
  const room = productCode === 'list' ? search.get('room')?.trim() || null : null;
  return <TryOnList key={`${clientId}|${room ?? ''}`} room={room} />;
}

function TryOnList({ room }) {
  const { clientId, productCode: codeParam } = useParams();
  // /try/:clientId/list is the list itself; any other code is a tag that was scanned.
  const productCode = codeParam === 'list' ? null : codeParam;
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [list, setList] = useState(() => openList(clientId, room));
  const [proof, setProof] = useState(() => heldShopProof(clientId));
  const [note, setNote] = useState(null);
  const [otherShopTag, setOtherShopTag] = useState(null);
  const [adding, setAdding] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [photo, setPhoto] = useState(null);           // { file, preview }
  const humanUrl = useRef(null);                       // the photo, uploaded once per photo
  const [running, setRunning] = useState(false);
  const [view, setView] = useState('list');            // list | results | staff
  const [at, setAt] = useState(0);
  const [comparing, setComparing] = useState(false);
  // The swipe between try-ons: how far the top card is dragged, and which way it is leaving.
  const [drag, setDrag] = useState({ x: 0, active: false });
  const [leaving, setLeaving] = useState(null);       // 'next' | 'prev' | null
  const dragFrom = useRef(null);
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const started = useRef(null);

  // The fitting room: how opening it went, and whether the number step or the "link has ended" pop-up is up.
  const [opening, setOpening] = useState({ state: room ? 'loading' : 'open' }); // loading | open | ended | offline
  const [askNumber, setAskNumber] = useState(false);
  const [endedAsk, setEndedAsk] = useState(null);     // { run } : what goes on once the pop-up is read
  const inRoom = (i) => !!room && !list.ended && i.fromRoom === true;

  useEffect(() => { saveList(clientId, room, list); }, [clientId, room, list]);
  /*
   * The photo survives the page opening again -- which it does every time a tag is scanned with the
   * phone's own camera -- for as long as TryOn2Buy keeps photos on the phone (20 minutes), so a
   * shopper who took it once is not asked again for the next tag.
   */
  useEffect(() => {
    let live = true;
    getActiveImage().then(r => { if (live && r?.file && !photo) setPhoto({ file: r.file, preview: URL.createObjectURL(r.file) }); }).catch(() => undefined);
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A note is a passing word ("added", "already in your list"), not something to dismiss.
  useEffect(() => { if (!note) return undefined; const t = setTimeout(() => setNote(null), 4000); return () => clearTimeout(t); }, [note]);
  const patch = (key, change) => setList(l => ({ ...l, items: l.items.map(i => (i.key === key ? { ...i, ...change } : i)) }));

  const add = async (code, variant, source = null) => {
    const key = keyOf(code, variant);
    const now = loadList(clientId, room);
    const same = (i) => i.key === key || (!variant && i.productCode === code);
    if (now.items.some(same)) {
      // Already here (say, first opened online) and now scanned in the shop: it keeps that source.
      if (source) setList(l => ({ ...l, items: l.items.map(i => (same(i) && !i.source ? { ...i, source } : i)) }));
      setNote('That piece is already in your list.');
      return;
    }
    if (now.items.length >= LIST_MAX) { setNote(`Your list is full (${LIST_MAX}). Try these on, or remove one first.`); return; }
    setAdding(true); setNote(null);
    const { garment, error } = await lookUp(clientId, code, variant);
    setAdding(false);
    if (error) { setNote(error); return; }
    const colours = Array.isArray(garment.colours) ? garment.colours : [];
    const item = {
      key: keyOf(code, garment.variantCode ?? null), productCode: garment.productCode, title: garment.title,
      variantCode: garment.variantCode ?? null, colourName: garment.colourName ?? null,
      imageUrl: garment.imageUrl, colours, status: 'new', resultUrl: null, liked: false, message: null,
      ...(source ? { source } : {})
    };
    // The tag may have named a colour the shop does not know: it comes back as the garment without one,
    // which can be in the list already. Checked against what came back, not what was scanned.
    // In a fitting room, another size of a colour already there is the same picture.
    const here = (i) => i.key === item.key || (!!room && !!item.colourName && i.productCode === item.productCode && i.colourName === item.colourName);
    if (loadList(clientId, room).items.some(here)) { setNote('That piece is already in your list.'); return; }
    setList(l => {
      if (l.items.some(i => i.key === item.key)) return l;
      // Scanned while in a fitting room: not one of its pieces, so only this one asks for the number.
      if (room) return { ...l, items: [...l.items, { ...item, fromRoom: false, needsNumber: garment.needsNumber === true }] };
      return { ...l, needsNumber: garment.needsNumber === true, items: [...l.items, item] };
    });
    setNote(`${garment.title}${garment.colourName ? ` (${garment.colourName})` : ''} added.`);
  };

  // A tag opened this page: add it, then show the list at its own address (a refresh must not add it again).
  useEffect(() => {
    if (!productCode || started.current === productCode) return;
    started.current = productCode;
    add(productCode, search.get('variant'), sourceOf(search.get('source'))).finally(() => navigate(`/try/${encodeURIComponent(clientId)}/list`, { replace: true }));
  }, [productCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScanned = (text) => {
    setScanning(false);
    const link = parseRoom(text); // the salesperson's QR, read with the camera in here
    if (link) { navigate(`/try/${encodeURIComponent(link.clientId)}/list?room=${encodeURIComponent(link.room)}`); return; }
    const tag = parseTag(text);
    if (!tag) { setNote('That QR is not a try-on tag. Scan the QR on the garment\'s tag.'); return; }
    if (tag.clientId !== clientId) {
      setOtherShopTag(tag);
      return;
    }
    add(tag.productCode, tag.variant, tag.source);
  };

  const choose = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const file = await shrinkPicked(picked);
    if (photo?.preview) URL.revokeObjectURL(photo.preview);
    humanUrl.current = null;
    setPhoto({ file, preview: URL.createObjectURL(file) });
    saveToHistory(file);
    // A new photo: every try-on is redone with it. A piece the salesperson has since taken away was
    // only here for its finished picture.
    setList(l => ({ ...l, items: l.items.filter(i => !i.leftRoom).map(i => ({ ...i, status: 'new', resultUrl: null, message: null })) }));
  };

  const items = list.items;
  const ready = (i) => i.variantCode || (i.colours ?? []).length <= 1;
  // Not 'unavailable': the shop has no try-ons left just now, and asking again would only fail again.
  const toDo = items.filter(i => !['done', 'working', 'unavailable'].includes(i.status) && ready(i));
  const done = items.filter(i => i.status === 'done');

  const tryOne = async (item, url) => {
    // Scanned in a fitting room, in a shop that asks for the number: ask before sending.
    if (room && !inRoom(item) && item.needsNumber && !proof) return 'number';
    patch(item.key, { status: 'working', message: null });
    try {
      const res = await fetch(`${INVENTORY_API_URL}/api/v1/public/tryon/${encodeURIComponent(clientId)}/${encodeURIComponent(item.productCode)}/generate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ humanImageUrl: url, ...(item.variantCode ? { variant: item.variantCode } : {}), ...(proof ? { token: proof } : {}), ...(inRoom(item) ? { room } : {}) })
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.data?.resultImageUrl) { patch(item.key, { status: 'done', resultUrl: body.data.resultImageUrl }); return 'ok'; }
      if (res.status === 400 && body?.needsNumber) { patch(item.key, { status: 'new' }); return 'number'; }
      if (res.status === 429 && /used/i.test(body?.message ?? '')) { patch(item.key, { status: 'unavailable', message: 'Not available just now. Ask the staff.' }); return 'stop'; }
      if (res.status === 429) { patch(item.key, { status: 'failed', message: 'Too many at once. Wait a few minutes, then try again.' }); return 'stop'; }
      if (res.status === 404) { patch(item.key, { status: 'failed', message: 'This piece cannot be tried on. Ask the staff.' }); return 'ok'; }
      patch(item.key, { status: 'failed', message: 'That one did not work. Try again.' });
      return 'ok';
    } catch {
      patch(item.key, { status: 'failed', message: 'We could not reach the shop. Try again.' });
      return 'ok';
    }
  };

  const tryAll = async (only, told = false) => {
    if (running || !photo) return;
    if (list.ended && !list.toldEnded && !told) { setEndedAsk({ run: () => tryAll(only, true) }); return; }
    // The salesperson's pieces first: a scanned one may stop to ask for the number.
    const queue = only ? [only] : [...toDo].sort((a, b) => Number(inRoom(b)) - Number(inRoom(a)));
    if (!queue.length) return;
    setRunning(true); setNote(null);
    try {
      if (!humanUrl.current) {
        try { humanUrl.current = (await uploadSelfie({ apiUrl: API_URL, file: photo.file, folder: 'human-images' })).url ?? null; }
        catch { humanUrl.current = null; }
        if (!humanUrl.current) { setNote('Your photo could not be sent. Check your connection and try again.'); return; }
      }
      let halt = null;
      const worker = async () => {
        while (queue.length && !halt) {
          const outcome = await tryOne(queue.shift(), humanUrl.current);
          if (outcome === 'number' || outcome === 'stop') halt = outcome;
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
      if (halt === 'number') {
        if (proof) { dropShopProof(clientId); setProof(null); }
        if (!room) setList(l => ({ ...l, needsNumber: true }));
        else {
          setAskNumber(true);
          // The room had the number, and now it is asked for: the link has run out while the page was open.
          if (!list.ended && (await refresh()) === 'ended') setEndedAsk({});
        }
      }
      if (halt === 'stop') {
        // Whatever was still waiting gets the same plain sentence; nothing about the shop's numbers.
        setList(l => ({ ...l, items: l.items.map(i => (queue.some(q => q.key === i.key) ? { ...i, status: 'unavailable', message: 'Not available just now. Ask the staff.' } : i)) }));
      }
    } finally { setRunning(false); }
  };

  // Rapid taps (like, unlike, like): only the final state goes to the shop, ~400 ms after the last tap,
  // and never a stale one. A pending heart is sent at once if the page is left.
  const latest = useRef(items); latest.current = items;
  const pendingHearts = useRef(new Map());          // productCode -> timer
  const lastSent = useRef(new Map());               // productCode -> JSON of the last body sent
  const sendHeart = (productCode, keepalive = false) => {
    const list = latest.current;
    const hearted = list.find(x => x.productCode === productCode && x.liked);
    const any = list.find(x => x.productCode === productCode);
    if (!any || !proof) return;
    /*
     * The shop keeps one heart per garment (the Customer card lists garments). Taking the heart off
     * one colour must not take it off the garment while another colour of it is still hearted here:
     * that colour is sent as the liked one instead.
     */
    const send = hearted ? { liked: true, variant: hearted.variantCode, source: hearted.source } : { liked: false, variant: (lastTapped.current.get(productCode) ?? any).variantCode, source: (lastTapped.current.get(productCode) ?? any).source };
    const body = JSON.stringify({ token: proof, liked: send.liked, ...(send.variant ? { variant: send.variant } : {}), ...(send.source ? { source: send.source } : {}) });
    if (lastSent.current.get(productCode) === body) return;     // nothing changed since the last one sent
    lastSent.current.set(productCode, body);
    fetch(`${INVENTORY_API_URL}/api/v1/public/tryon/${encodeURIComponent(clientId)}/${encodeURIComponent(productCode)}/liked`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive
    }).catch(() => lastSent.current.delete(productCode));
  };
  /*
   * A fitting room keeps a heart per colour, set only from this phone, and the last tap wins. So each
   * piece sends its own, one request at a time; `unsent` stays on it until the shop has answered, and
   * such a heart is kept and sent again when the page comes back.
   */
  const heartBusy = useRef(new Set());
  const heartSettled = useRef(new Map());           // piece key -> when its last heart was answered
  const sendRoomHeart = async (key, keepalive = false) => {
    const item = latest.current.find(x => x.key === key);
    if (!item || !inRoom(item) || (heartBusy.current.has(key) && !keepalive)) return;
    heartBusy.current.add(key);
    let saved = null;
    try {
      const res = await fetch(`${INVENTORY_API_URL}/api/v1/public/tryon/${encodeURIComponent(clientId)}/${encodeURIComponent(item.productCode)}/liked`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive,
        body: JSON.stringify({ room, ...(proof ? { token: proof } : {}), liked: item.liked, ...(item.variantCode ? { variant: item.variantCode } : {}) })
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) saved = body?.data?.saved === true;
    } catch { /* kept as unsent */ }
    heartBusy.current.delete(key);
    if (saved === null) return;
    heartSettled.current.set(key, Date.now());
    const now = latest.current.find(x => x.key === key);
    if (now && now.liked !== item.liked) { sendRoomHeart(key); return; } // tapped again meanwhile
    setList(l => ({ ...l, items: l.items.map(x => (x.key === key && x.liked === item.liked ? { ...x, unsent: false } : x)) }));
    // Not taken as the room's: the link may have run out unnoticed, and this heart did not reach the staff.
    if (!saved && (await refresh()) === 'ended') setEndedAsk({});
  };

  /** Ask the shop what is in the room now. 'ended' when the link has run out. */
  const asking = useRef(null);
  const refresh = () => {
    if (!room) return Promise.resolve('open');
    asking.current ??= (async () => {
      const since = Date.now();
      const { data, ended, message } = await fetchRoom(clientId, room);
      if (data) {
        setList(l => mergeRoom(l, data, (key) => (heartSettled.current.get(key) ?? 0) >= since || heartBusy.current.has(key)));
        setOpening({ state: 'open', at: Date.now() });
        return 'open';
      }
      if (ended) setList(l => ({ ...l, ended: true }));
      setOpening(o => (o.state === 'open' ? o : { state: ended ? 'ended' : 'offline', message }));
      return ended ? 'ended' : 'offline';
    })().finally(() => { asking.current = null; });
    return asking.current;
  };
  const refreshNow = useRef(refresh); refreshNow.current = refresh;
  // On opening, and each time the page comes back to the front: the salesperson may have changed the pieces.
  useEffect(() => {
    if (!room) return undefined;
    tidyRoomLists(ROOM_KEPT_MS);
    refreshNow.current();
    const back = () => { if (document.visibilityState === 'visible') refreshNow.current(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('pageshow', back); };
  }, [room]);
  // Hearts that never got through go again once the room has answered.
  const resend = useRef(null); resend.current = () => items.filter(i => i.unsent && !pendingHearts.current.has(i.key)).forEach(i => sendRoomHeart(i.key));
  useEffect(() => { if (opening.at) resend.current(); }, [opening.at]);

  const lastTapped = useRef(new Map());             // productCode -> the colour last tapped (for an un-like)
  const like = (item) => {
    if (room && list.ended && !list.toldEnded) setEndedAsk({});
    if (inRoom(item)) {
      patch(item.key, { liked: !item.liked, unsent: true });
      clearTimeout(pendingHearts.current.get(item.key));
      pendingHearts.current.set(item.key, setTimeout(() => { pendingHearts.current.delete(item.key); flushHeart.current(item.key); }, 400));
      return;
    }
    patch(item.key, { liked: !item.liked });
    lastTapped.current.set(item.productCode, item);
    if (!proof) return;
    clearTimeout(pendingHearts.current.get(item.productCode));
    pendingHearts.current.set(item.productCode, setTimeout(() => { pendingHearts.current.delete(item.productCode); flushHeart.current(item.productCode); }, 400));
  };
  // Always this render's senders: the ones from the first render did not have a number proved since.
  // A waiting heart is filed under its piece in a fitting room, and under its garment otherwise.
  const flushHeart = useRef(null);
  flushHeart.current = (key, keepalive = false) => (latest.current.some(i => i.key === key && inRoom(i)) ? sendRoomHeart(key, keepalive) : sendHeart(key, keepalive));
  useEffect(() => {
    const flush = () => { for (const [key, t] of pendingHearts.current) { clearTimeout(t); flushHeart.current(key, true); } pendingHearts.current.clear(); };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);


  // ── A fitting room that has not opened yet: still asking, ended, or no connection ──
  if (room && !list.opened) {
    const s = opening.state;
    return (
      <div className="min-h-[100dvh] bg-[#faf7f2] text-[#1a1410] font-sans flex flex-col items-center justify-center text-center gap-6 px-8">
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-8 object-contain" />
        {s === 'ended' || s === 'offline' ? (
          <>
            <p role="status" className="font-serif text-[24px] leading-snug max-w-[16em]">{opening.message}</p>
            {s === 'offline' && <button type="button" onClick={() => { setOpening({ state: 'loading' }); refresh(); }} className="h-12 px-7 rounded-full bg-accent hover:bg-accent-dark text-white text-[14px] font-semibold">Try again</button>}
          </>
        ) : <p role="status" className="flex items-center gap-2.5 text-[15px]"><Loader2 className="w-5 h-5 animate-spin" /> Getting your pieces</p>}
      </div>
    );
  }

  // ── The number, before anything else, when this shop asks for it ──
  if (((list.needsNumber && !list.ended) || askNumber) && !proof && items.length && !endedAsk) {
    const piece = (askNumber && items.find(i => !inRoom(i) && i.status !== 'done')) || items[0];
    return <ShopperNumberGate clientId={clientId} garmentTitle={piece.title} garmentImageUrl={piece.imageUrl} onProved={(t) => { setProof(t); setAskNumber(false); }}
      onSkip={askNumber && !(list.needsNumber && !list.ended) ? () => setAskNumber(false) : undefined} />;
  }
  const closeEnded = () => { const run = endedAsk?.run; setEndedAsk(null); setList(l => ({ ...l, toldEnded: true })); run?.(); };
  const endedPopup = (
    <Dialog open={!!endedAsk} onClose={closeEnded} title="The shop's link has ended" heading="The shop's link has ended"
      footer={<button type="button" onClick={closeEnded} className="h-11 w-full sm:w-auto sm:px-6 rounded-lg bg-ink text-white text-[14px] font-medium">Continue</button>}>
      <p>Your photo, try-ons and favourites are still here. New favourites no longer reach the staff, so show them this screen or ask for a new link.</p>
    </Dialog>
  );

  const muted = 'text-[#8a7f72]';
  const primary = 'relative overflow-hidden flex-1 h-14 rounded-full bg-accent hover:bg-accent-dark disabled:opacity-60 text-white text-[13px] font-semibold tracking-[0.5px] flex items-center justify-center gap-2 shadow-[0_8px_20px_-8px_rgba(194,65,12,0.6)] transition-colors';
  const secondary = 'h-14 px-5 rounded-full border border-[#d9cfc0] bg-white text-[13px] font-semibold flex items-center justify-center gap-2';
  const header = (back) => (
    <header className="sticky top-0 z-30 bg-[#faf7f2]/90 backdrop-blur border-b border-[rgba(26,20,16,0.06)]">
      <div className="h-14 max-w-[560px] mx-auto px-3 flex items-center justify-between">
        <div className="w-10">
          {back && <button type="button" onClick={back} aria-label="Back" className="w-10 h-10 grid place-items-center rounded-full hover:bg-black/5"><ArrowLeft className="w-5 h-5" /></button>}
        </div>
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-7 object-contain" />
        <div className="w-10" />
      </div>
    </header>
  );
  const bottomBar = (children, hint) => (
    <div className="fixed bottom-0 inset-x-0 z-30 bg-gradient-to-t from-[#faf7f2] via-[#faf7f2] to-[#faf7f2]/0 pt-6 px-4" style={{ paddingBottom: 'calc(14px + env(safe-area-inset-bottom))' }}>
      {hint && <p className="max-w-[560px] mx-auto text-center text-[12px] text-[#8a5a2b] mb-2">{hint}</p>}
      <div className="max-w-[560px] mx-auto flex gap-2">{children}</div>
    </div>
  );
  const toast = note && (
    <div role="status" className="fixed top-16 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
      <div className="bg-[#1a1410] text-white text-[13px] rounded-full px-4 py-2.5 shadow-lg max-w-[92vw] text-center">{note}</div>
    </div>
  );

  // ── Show the hearted pieces to the salesperson ──
  if (view === 'staff') {
    const hearted = items.filter(i => i.liked);
    return (
      <div className="min-h-[100dvh] bg-[#1a1410] text-white font-sans">
        <header className="h-14 max-w-[560px] mx-auto px-3 flex items-center">
          <button type="button" onClick={() => setView('results')} aria-label="Back to my try-ons" className="w-10 h-10 grid place-items-center rounded-full hover:bg-white/10"><ArrowLeft className="w-5 h-5" /></button>
        </header>
        <main className="max-w-[560px] mx-auto px-5 pb-10">
          <p className="text-[11px] uppercase tracking-[2px] text-white/55">Show this screen to the salesperson</p>
          <h1 className="font-serif text-[34px] leading-tight mt-1 mb-5">Please bring these</h1>
          {hearted.length === 0 ? (
            <p className="text-[15px] text-white/75 leading-relaxed">Tap the heart on the try-ons you like. They appear here for the staff.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {hearted.map((i, n) => (
                <li key={i.key} className="bg-white text-[#1a1410] rounded-2xl p-3 flex gap-3 items-center">
                  <span className="w-7 h-7 shrink-0 rounded-full bg-accent text-white grid place-items-center text-[13px] font-bold">{n + 1}</span>
                  <img src={i.imageUrl} alt="" className="w-16 aspect-[3/4] object-cover rounded-lg" />
                  <div className="min-w-0">
                    <div className="font-serif text-[19px] leading-tight">{i.title}</div>
                    {i.colourName && <div className="text-[14px] mt-0.5">{i.colourName}</div>}
                    <div className="font-mono text-[18px] font-bold tracking-wide mt-1 break-all">{i.productCode}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </main>
      </div>
    );
  }

  // ── One try-on at a time: a stack of cards, swiped ──
  if (view === 'results' && done.length) {
    const n = Math.min(at, done.length - 1);
    const i = done[n];
    const favourites = items.filter(x => x.liked).length;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const canGo = (dir) => (dir === 'next' ? n < done.length - 1 : n > 0);
    // Which card waits underneath: the next one, or the previous one while dragging back.
    const underDir = leaving ?? (drag.x > 0 ? 'prev' : 'next');
    const under = canGo(underDir) ? done[underDir === 'next' ? n + 1 : n - 1] : null;
    const progress = leaving ? 1 : Math.min(Math.abs(drag.x) / 220, 1);
    const go = (dir) => { if (!leaving && canGo(dir)) { setComparing(false); setLeaving(dir); } };
    const landed = () => {
      if (!leaving) return;
      setAt(leaving === 'next' ? n + 1 : n - 1);
      setLeaving(null);
      setDrag({ x: 0, active: false });
    };
    const pointer = {
      onPointerDown: (e) => { if (leaving) return; dragFrom.current = e.clientX; e.currentTarget.setPointerCapture?.(e.pointerId); setDrag({ x: 0, active: true }); },
      onPointerMove: (e) => {
        if (dragFrom.current === null) return;
        const dx = e.clientX - dragFrom.current;
        // Past the first or the last one, it only gives a little, then springs back.
        const atEnd = (dx < 0 && !canGo('next')) || (dx > 0 && !canGo('prev'));
        setDrag({ x: atEnd ? dx * 0.25 : dx, active: true });
      },
      onPointerUp: () => {
        if (dragFrom.current === null) return;
        dragFrom.current = null;
        const dir = drag.x < -70 ? 'next' : drag.x > 70 ? 'prev' : null;
        if (dir && canGo(dir)) { setDrag(d => ({ ...d, active: false })); setLeaving(dir); }
        else setDrag({ x: 0, active: false });
      },
      onPointerCancel: () => { dragFrom.current = null; setDrag({ x: 0, active: false }); }
    };
    const topTransform = reduce
      ? 'none'
      : leaving === 'next' ? 'translateX(-118%) rotate(-7deg)'
      : leaving === 'prev' ? 'translateX(118%) rotate(7deg)'
      : `translateX(${drag.x}px) rotate(${drag.x / 28}deg)`;
    const easing = 'cubic-bezier(0.2, 0.75, 0.25, 1)';
    const hold = {
      onPointerDown: (e) => { e.stopPropagation(); setComparing(true); },
      onPointerUp: (e) => { e.stopPropagation(); setComparing(false); },
      onPointerLeave: () => setComparing(false), onPointerCancel: () => setComparing(false)
    };
    return (
      <div className="min-h-[100dvh] bg-[#faf7f2] text-[#1a1410] font-sans pb-32 overflow-x-hidden">
        {header(() => setView('list'))}
        {endedPopup}
        <main className="max-w-[560px] mx-auto px-4 pt-4">
          <div className="relative" style={{ aspectRatio: '3 / 4' }} tabIndex={0} aria-label={`Try-on ${n + 1} of ${done.length}. Swipe, or use the arrow keys.`}
            onKeyDown={(e) => { if (e.key === 'ArrowRight') go('next'); if (e.key === 'ArrowLeft') go('prev'); }}>
            {/* The card underneath: rises to the front as the top one is swiped away. */}
            {under && (
              <div aria-hidden="true" className="absolute inset-0 rounded-3xl overflow-hidden bg-[#ebe4d8]"
                style={{
                  transform: reduce ? 'none' : `translateY(${14 * (1 - progress)}px) scale(${0.93 + 0.07 * progress})`,
                  opacity: reduce ? (leaving ? 1 : 0) : 0.55 + 0.45 * progress,
                  transition: drag.active ? 'none' : `transform 320ms ${easing}, opacity 320ms ${easing}`
                }}>
                <img src={under.resultUrl} alt="" className="w-full h-full object-cover" />
              </div>
            )}
            {/* The card on top: follows the finger, and leaves to the side. */}
            <div key={i.key} className="absolute inset-0 rounded-3xl overflow-hidden bg-[#ebe4d8] shadow-[0_18px_40px_-18px_rgba(26,20,16,0.45)] cursor-grab active:cursor-grabbing select-none"
              {...pointer}
              onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === (reduce ? 'opacity' : 'transform')) landed(); }}
              style={{
                touchAction: 'pan-y',
                transform: topTransform,
                opacity: reduce && leaving ? 0 : 1,
                transition: drag.active ? 'none' : `transform 320ms ${easing}, opacity 240ms ease-out`
              }}>
              <img src={i.resultUrl} alt={`${i.title}, on you`} draggable={false} className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
              {photo?.preview && comparing && <img src={photo.preview} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover pointer-events-none" />}
              <span className="absolute top-3 left-3 bg-[#1a1410]/70 text-white text-[12px] font-semibold rounded-full px-3 py-1">{n + 1} of {done.length}{running ? ' · more coming' : ''}</span>
              {photo?.preview && (
                <button type="button" {...hold} className="absolute bottom-3 left-3 bg-white/90 rounded-full px-4 h-11 text-[12px] font-semibold select-none">{comparing ? 'Your photo' : 'Hold to compare'}</button>
              )}
              <GoldThreadHeart liked={i.liked} onToggle={() => like(i)}
                className="absolute bottom-3 right-3 w-12 h-12 rounded-full bg-white shadow-lg grid place-items-center active:scale-95 transition-transform" />
            </div>
          </div>

          {done.length > 1 && (
            <div className="flex justify-center gap-1.5 mt-4" aria-hidden="true">
              {done.map((x, k) => <span key={x.key} className={`h-1.5 rounded-full transition-all duration-300 ${k === n ? 'w-5 bg-[#1a1410]' : 'w-1.5 bg-[#d9cfc0]'}`} />)}
            </div>
          )}

          <div className="mt-3">
            <h2 className="font-serif text-[24px] leading-tight">{i.title}</h2>
            {i.colourName && <div className={`text-[13px] ${muted} mt-0.5`}>{i.colourName}</div>}
          </div>

          {done.length > 1 && (
            <div className="flex gap-2 mt-4 overflow-x-auto pb-1" aria-label="All your try-ons">
              {done.map((x, k) => (
                <button key={x.key} type="button" onClick={() => { setComparing(false); setAt(k); }} aria-label={`Show ${x.title}${x.colourName ? `, ${x.colourName}` : ''}`}
                  className={`relative shrink-0 w-14 aspect-[3/4] rounded-xl overflow-hidden transition-opacity ${k === n ? 'ring-2 ring-accent ring-offset-2 ring-offset-[#faf7f2]' : 'opacity-70'}`}>
                  <img src={x.resultUrl} alt="" className="w-full h-full object-cover" />
                  {x.liked && <Heart className="absolute top-1 right-1 w-3.5 h-3.5 fill-[#d6334a] text-[#d6334a]" />}
                </button>
              ))}
            </div>
          )}
          <p className={`text-[11px] ${muted} mt-4 leading-relaxed`}>A picture made by a computer, to give you an idea. The real thing may sit differently.</p>
        </main>
        {bottomBar(
          <button type="button" className={primary} onClick={() => setView('staff')}>
            <Users className="w-5 h-5" /> Show my favourites to staff{favourites ? ` (${favourites})` : ''}
          </button>
        )}
      </div>
    );
  }

  // ── The fitting room ──
  const fromShop = items.some(i => i.fromRoom);
  // In a fitting room the pieces are there already: the first step is done.
  const step = fromShop ? (photo ? 2 : 1) : done.length ? 2 : photo ? 1 : 0;
  const total = items.filter(ready).length;
  const pct = total ? Math.round((done.length / total) * 100) : 0;
  return (
    <div className="min-h-[100dvh] bg-[#faf7f2] text-[#1a1410] font-sans pb-36">
      {header(null)}
      {toast}
      {endedPopup}
      <ConfirmDialog
        open={!!otherShopTag}
        title="This tag is from another shop"
        lines={['Open that shop\'s list? Your list here stays.']}
        confirmLabel="Open that shop"
        cancelLabel="Stay here"
        onCancel={() => setOtherShopTag(null)}
        onConfirm={() => { const t = otherShopTag; setOtherShopTag(null); navigate(`/try/${encodeURIComponent(t.clientId)}/${encodeURIComponent(t.productCode)}${t.variant ? `?variant=${encodeURIComponent(t.variant)}` : ''}`); }}
      />
      <main className="max-w-[560px] mx-auto px-4 pt-5">
        <ol className="flex items-center gap-2 text-[11px] uppercase tracking-[1.5px]" aria-label="Steps">
          {[fromShop ? 'Pieces' : 'Scan', 'Photo', 'See'].map((label, k) => (
            <li key={label} className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full grid place-items-center text-[11px] font-bold ${k < step ? 'bg-[#1a1410] text-white' : k === step ? 'bg-accent text-white' : 'bg-[#ebe4d8] text-[#8a7f72]'}`}>
                {k < step ? <Check className="w-3.5 h-3.5" /> : k + 1}
              </span>
              <span className={k === step ? 'font-semibold' : muted}>{label}</span>
              {k < 2 && <span className="w-5 h-px bg-[#d9cfc0]" aria-hidden="true" />}
            </li>
          ))}
        </ol>

        <h1 className="font-serif text-[32px] leading-tight mt-4">Your fitting room <span className={`text-[22px] ${muted}`}>({items.length})</span></h1>
        <p className={`text-[13px] ${muted} mt-1`}>{fromShop ? 'The pieces you liked are here. Take one photo and see yourself in all of them.' : 'Scan the tag on each piece you like. One photo, and you see yourself in all of them.'}</p>

        <ul className="grid grid-cols-2 gap-3 mt-5">
          {items.map(i => {
            const working = i.status === 'working';
            const isDone = i.status === 'done';
            const trouble = i.status === 'failed' || i.status === 'unavailable';
            return (
              <li key={i.key} data-piece className="flex flex-col">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#ebe4d8] shadow-[0_6px_18px_-10px_rgba(26,20,16,0.4)]">
                  <img src={isDone && i.resultUrl ? i.resultUrl : i.imageUrl} alt="" className={`absolute inset-0 w-full h-full object-cover transition-opacity ${working ? 'opacity-70' : ''}`} />
                  {working && (
                    <div className="absolute inset-0 grid place-items-center bg-[#1a1410]/25">
                      <span className="bg-white/95 rounded-full px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Putting it on you…</span>
                    </div>
                  )}
                  {isDone && <span className="absolute top-2 left-2 bg-white/95 text-[#2e7d4f] rounded-full px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1"><Check className="w-3.5 h-3.5" />Ready</span>}
                  {!working && (
                    <button type="button" aria-label={`Remove ${i.title}`} onClick={() => setList(l => ({ ...l, items: l.items.filter(x => x.key !== i.key), ...(i.fromRoom ? { hidden: [...(l.hidden ?? []), i.key] } : {}) }))}
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 grid place-items-center shadow-sm"><X className="w-4 h-4" /></button>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1a1410]/85 via-[#1a1410]/35 to-transparent pt-12 pb-3 px-3 text-white">
                    <div className="font-serif text-[16px] leading-tight line-clamp-2">{i.title}</div>
                    <div className="text-[11px] opacity-90 mt-0.5">{i.colourName ?? (ready(i) ? '' : 'Choose the colour you are holding')}</div>
                  </div>
                  {trouble && (
                    <div className="absolute inset-x-2 bottom-2 bg-white rounded-xl p-2.5 text-[11px] leading-snug text-[#a3262a] flex items-center gap-2 shadow">
                      <span className="flex-1">{i.message}</span>
                      {i.status === 'failed' && photo && !running && (
                        <button type="button" aria-label={`Try ${i.title} again`} onClick={() => tryAll(i)} className="w-8 h-8 shrink-0 rounded-full bg-[#faf7f2] grid place-items-center"><RefreshCw className="w-4 h-4 text-[#1a1410]" /></button>
                      )}
                    </div>
                  )}
                </div>
                {!ready(i) && (
                  <div role="radiogroup" aria-label={`Colour of ${i.title}`} className="flex flex-wrap gap-1.5 mt-2">
                    {i.colours.map(c => (
                      <button key={c.variantCode} type="button" role="radio" aria-checked={false}
                        onClick={() => {
                          const k = keyOf(i.productCode, c.variantCode);
                          if (items.some(x => x.key === k)) { setNote('That colour is already in your list.'); return; }
                          setList(l => ({ ...l, items: l.items.map(x => (x.key === i.key ? { ...x, key: k, variantCode: c.variantCode, colourName: c.colourName ?? null, imageUrl: c.imageUrl ?? x.imageUrl } : x)) }));
                        }}
                        className="px-3 h-8 rounded-full border border-[#d9cfc0] bg-white text-[12px] font-medium">{c.colourName ?? c.variantCode}</button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
          {items.length < LIST_MAX && (
            // Empty: the scan card is the whole first step, across the full width. With pieces it is
            // one more tile beside them (it used to sit alone in the left half of an empty grid).
            <li className={items.length === 0 ? 'col-span-2' : ''}>
              <button type="button" onClick={() => setScanning(true)} disabled={adding} data-scan-card
                className={`w-full ${items.length === 0 ? 'aspect-[4/3] gap-3 px-8' : 'aspect-[3/4] gap-2 px-3'} rounded-2xl border-2 border-dashed border-[#d9cfc0] bg-white/40 flex flex-col items-center justify-center text-center active:bg-white`}>
                <span className={`${items.length === 0 ? 'w-16 h-16' : 'w-12 h-12'} rounded-full bg-[#1a1410] text-white grid place-items-center`}>
                  {adding ? <Loader2 className="w-5 h-5 animate-spin" /> : <ScanLine className={items.length === 0 ? 'w-7 h-7' : 'w-5 h-5'} />}
                </span>
                {items.length === 0 ? (
                  <>
                    <span className="font-serif text-[24px] leading-tight">Scan your first tag</span>
                    <span className={`text-[13px] ${muted} max-w-[18em]`}>Point your phone's camera at the QR on the garment's tag.</span>
                  </>
                ) : (
                  <>
                    <span className="font-serif text-[18px] leading-tight">Scan next tag</span>
                    <span className={`text-[11px] ${muted}`}>{items.length} of {LIST_MAX} pieces</span>
                  </>
                )}
              </button>
            </li>
          )}
        </ul>

        {items.length > 0 && (
          <section className="mt-6 rounded-2xl bg-white border border-[rgba(26,20,16,0.06)] p-4 flex items-center gap-4" aria-label="Your photo">
            {photo
              ? <img src={photo.preview} alt="Your photo" className="w-16 aspect-[3/4] rounded-xl object-cover" />
              : (
                <div className="w-16 aspect-[3/4] rounded-xl bg-[#f3eee6] grid place-items-center" aria-hidden="true">
                  <svg viewBox="0 0 40 56" className="w-9 text-[#b9ab98]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="20" cy="14" r="6" /><path d="M20 21v18M12 28l8-6 8 6M14 52l6-13 6 13" /></svg>
                </div>
              )}
            <div className="flex-1 min-w-0">
              <div className="font-serif text-[19px] leading-tight">{photo ? 'Your photo' : 'Add your photo'}</div>
              <div className={`text-[12px] ${muted} mt-0.5 leading-snug`}>{photo ? 'Used for every piece, then deleted.' : 'Head to toe, facing forward, against a plain wall.'}</div>
              <div className="flex gap-4 mt-2 text-[12px] font-semibold">
                <button type="button" onClick={() => cameraRef.current?.click()} disabled={running} className="flex items-center gap-1.5 text-accent"><Camera className="w-4 h-4" />{photo ? 'Retake' : 'Camera'}</button>
                <button type="button" onClick={() => galleryRef.current?.click()} disabled={running} className="flex items-center gap-1.5"><Images className="w-4 h-4" />Gallery</button>
              </div>
            </div>
          </section>
        )}

        <input ref={cameraRef} type="file" accept="image/jpeg,image/png,image/webp" capture onChange={choose} className="hidden" aria-label="Take a photo" />
        <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="hidden" aria-label="Choose a photo" />
      </main>

      {items.length > 0 && bottomBar(
        <>
          {done.length > 0 && (toDo.length > 0 || running) && (
            <button type="button" className={secondary} onClick={() => { setAt(0); setView('results'); }}>See ({done.length})</button>
          )}
          {!photo ? (
            <button type="button" className={primary} onClick={() => cameraRef.current?.click()}><Camera className="w-5 h-5" /> Add your photo</button>
          ) : running ? (
            <button type="button" className={primary} disabled>
              <span className="absolute inset-y-0 left-0 bg-accent-dark transition-all duration-500" style={{ width: `${pct}%` }} aria-hidden="true" />
              <span className="relative flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Trying on {done.length} of {total}…</span>
            </button>
          ) : toDo.length > 0 ? (
            <button type="button" className={primary} onClick={() => tryAll()}><Sparkles className="w-5 h-5" /> {toDo.length === 1 ? 'Try this one on' : `Try on all ${toDo.length}`}</button>
          ) : done.length > 0 ? (
            <button type="button" className={primary} onClick={() => { setAt(0); setView('results'); }}><Sparkles className="w-5 h-5" /> See my try-ons ({done.length})</button>
          ) : (
            <button type="button" className={primary} disabled>{items.some(i => i.status === 'unavailable') ? 'Not available just now. Ask the staff.' : 'Choose the colours above'}</button>
          )}
        </>,
        !running && items.some(i => !ready(i))
          ? `${items.filter(i => !ready(i)).length === 1 ? '1 piece needs' : `${items.filter(i => !ready(i)).length} pieces need`} a colour first. Tap it above.`
          : null
      )}
      {scanning && <QrScanner onFound={onScanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
