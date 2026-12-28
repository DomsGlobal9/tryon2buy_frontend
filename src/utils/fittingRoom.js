import { INVENTORY_API_URL } from '../config';

/**
 * A fitting room (28 Dec 2026): the pieces a customer picked with the salesperson, opened together on
 * the customer's own phone from one QR: /try/<shop>/list?room=<code>.
 *
 * Scaleezy Inventory owns the room and the code is its only key. The salesperson can change the pieces
 * while the link stays the same, so the page asks again whenever it comes back to the front.
 */

/** The fitting room a QR points at, or null. */
export function parseRoom(text) {
  try {
    const url = new URL(String(text).trim());
    const shop = /^\/try\/([^/]+)\/list\/?$/.exec(url.pathname)?.[1];
    const room = url.searchParams.get('room')?.trim();
    return shop && room ? { clientId: decodeURIComponent(shop), room } : null;
  } catch { return null; }
}

/** { data } | { ended, message } | { message } when the shop could not be reached. */
export async function fetchRoom(clientId, room) {
  const offline = { message: 'We could not reach the shop. Check your connection and try again.' };
  try {
    const res = await fetch(`${INVENTORY_API_URL}/api/v1/public/tryon/${encodeURIComponent(clientId)}/room/${encodeURIComponent(room)}`, { cache: 'no-store' });
    const body = await res.json().catch(() => null);
    if (res.status === 404) return { ended: true, message: 'This link has ended. Please ask the staff for a new one.' };
    return res.ok && Array.isArray(body?.data?.pieces) ? { data: body.data } : offline;
  } catch { return offline; }
}

/**
 * The room's pieces laid over what this phone holds.
 *   - A piece still there keeps its try-on. Another size of the same colour is the same picture.
 *   - One taken away stays only for a try-on finished or under way; otherwise it goes.
 *   - One the customer removed here stays removed, until the salesperson takes it off and adds it again.
 *   - The room knows the hearts, except one tapped here that it has not answered yet (`unsent`, or
 *     `heartIsNewer` for one answered while we were asking).
 */
export function mergeRoom(list, data, heartIsNewer = () => false) {
  const held = list.items;
  const used = new Set();
  const inRoom = new Set(data.pieces.map(p => `${p.productCode}|${p.variantCode ?? ''}`));
  const hidden = (list.hidden ?? []).filter(k => inRoom.has(k));
  const pieces = [];
  for (const p of data.pieces) {
    const key = `${p.productCode}|${p.variantCode ?? ''}`;
    const old = held.find(i => i.key === key && !used.has(i))
      ?? held.find(i => !used.has(i) && p.colourName && i.productCode === p.productCode && i.colourName === p.colourName);
    if (!old) {
      if (hidden.includes(key)) continue;
      pieces.push({
        key, productCode: p.productCode, title: p.title, variantCode: p.variantCode ?? null, colourName: p.colourName ?? null,
        imageUrl: p.imageUrl, colours: [], status: 'new', resultUrl: null, liked: p.liked === true, message: null, fromRoom: true
      });
      continue;
    }
    used.add(old);
    // Being tried on right now: its answer comes back under the key it left with.
    const same = old.status === 'working' ? {} : { key, variantCode: p.variantCode ?? null };
    pieces.push({
      ...old, ...same, title: p.title, imageUrl: p.imageUrl, colours: [], fromRoom: true, leftRoom: false,
      liked: old.unsent || heartIsNewer(old.key) ? old.liked : p.liked === true
    });
  }
  const rest = held.filter(i => !used.has(i)).flatMap(i => {
    if (!i.fromRoom && !i.leftRoom) return [i];     // scanned from a tag
    return ['done', 'working'].includes(i.status) ? [{ ...i, fromRoom: false, leftRoom: true, unsent: false }] : [];
  });
  return { ...list, opened: true, ended: false, toldEnded: false, needsNumber: data.needsNumber === true, hidden, items: [...pieces, ...rest] };
}

/** Rooms are for one visit: their lists do not pile up on the phone. */
export function tidyRoomLists(keptMs) {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!/^t2b_list:[^:]+:/.test(k)) continue;
      let at = 0;
      try { at = JSON.parse(localStorage.getItem(k))?.at ?? 0; } catch { /* broken: goes too */ }
      if (Date.now() - at > keptMs) localStorage.removeItem(k);
    }
  } catch { /* private window */ }
}
