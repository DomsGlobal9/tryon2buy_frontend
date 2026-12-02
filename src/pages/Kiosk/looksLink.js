/**
 * The address a shopper's phone opens from the kiosk's QR code. The pictures ride after the #, which
 * no server ever sees. The long storage address they share is sent once, so the code stays easy to
 * scan from a big screen.
 */
export function looksLink(results, shopName) {
  const urls = results.map(r => r.url);
  let p = urls[0] ?? '';
  for (const u of urls) while (p && !u.startsWith(p)) p = p.slice(0, -1);
  p = p.slice(0, p.lastIndexOf('/') + 1);
  const payload = { s: shopName || '', p, l: results.map(r => ({ u: r.url.slice(p.length), t: r.title, c: r.colourName || '' })) };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${window.location.origin}/looks#${b64}`;
}

export function readLooks(hash) {
  try {
    const s = hash.replace(/^#/, '').replace(/-/g, '+').replace(/_/g, '/');
    const d = JSON.parse(decodeURIComponent(escape(atob(s))));
    const p = typeof d.p === 'string' ? d.p : '';
    // Only pictures from https addresses are shown; anything else in a hand-made link is dropped.
    const looks = (Array.isArray(d.l) ? d.l : []).map(x => ({ url: p + String(x.u || ''), title: String(x.t || ''), colourName: String(x.c || '') }))
      .filter(x => /^https:\/\//.test(x.url));
    return { shop: String(d.s || ''), looks };
  } catch { return null; }
}
