import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Heart, Check, X, RefreshCw, WifiOff } from 'lucide-react';
import { API_URL } from '../../config';
import { uploadSelfie } from '../../utils/imageUpload';
import * as api from './kioskApi';
import KioskCamera from './KioskCamera';
import KioskQr from './KioskQr';
import { looksLink } from './looksLink';
import { NumberPad, Digits } from './NumberPad';
import './kiosk.css';

/**
 * The shop-floor kiosk (Dec 2026): a big screen with a camera. Pick up to four of the shop's pieces,
 * one photo, see yourself in all of them. Plan and every scenario: D:\downloads\tryon-kiosk\PLAN-kiosk.md.
 *
 * Privacy rule for the next shopper: nothing about a shopper is written to this device. Their photo,
 * picks, results and WhatsApp pass live in memory only and are wiped (and the uploaded photo removed
 * from our storage) when they finish, tap Delete, or walk away. Only the kiosk sign-in (a token, never the PIN) is kept here.
 */

const MAX_PICKS = 4;
const AT_ONCE = 2;
const MAX_TRIES = 8;           // try-ons per shopper, including "another colour"
const IDLE_MS = 60_000;
const STILL_THERE_S = 10;
const SESSION_KEY = 't2b_kiosk_session';
const readSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } };
const writeSession = (s) => { try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch { /* this visit only */ } };
const CHECK_EVERY_MS = 5 * 60_000;

const fresh = () => ({ picks: [], photo: null, proof: null, tries: 0 });
const keyOf = (p) => `${p.productCode}|${p.variantCode ?? ''}`;
const titleCase = (s) => String(s || '').replace(/\b\w/g, c => c.toUpperCase());

/**
 * Who may run this screen is decided by the TryOn2Buy backend: the shop's owner sets a 6-digit PIN
 * in their portal (Shop kiosk), staff type it here, and the server hands back a kiosk-only token.
 * The device keeps that token and the shop code (so after a restart only the PIN is asked), never
 * the PIN itself.
 */
export default function KioskPage() {
  const { clientId } = useParams();
  const [session, setSession] = useState(() => {
    const s = readSession();
    if (!s?.token || !s?.shop?.code) return null;
    if (clientId && s.shop.code !== clientId) return null;            // a link for another shop
    if (s.expiresAt && new Date(s.expiresAt) < new Date()) return null;
    return s;
  });
  const signOut = useCallback(() => { const s = readSession(); writeSession(s?.shop ? { shop: s.shop } : null); setSession(null); }, []);

  // A sign-out from the portal, a new PIN or an expired token lands here within minutes.
  useEffect(() => {
    if (!session?.token) return undefined;
    let live = true;
    const check = async () => {
      const r = await api.kioskStillOn(session.token);
      if (!live) return;
      if (r.signedOut) { signOut(); return; }
      if (r.ok && session.expiresAt && new Date(session.expiresAt) - Date.now() < 2 * 3600_000) {
        const n = await api.renewKiosk(session.token);
        if (n && live) { writeSession(n); setSession(n); }
      }
    };
    check();
    const t = setInterval(check, CHECK_EVERY_MS);
    const wake = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', wake);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', wake); };
  }, [session?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session?.token) {
    const remembered = readSession()?.shop;
    const code = clientId || remembered?.code || '';
    return <KioskSignIn code={code} onSignedIn={(s) => { writeSession(s); setSession(s); }} />;
  }
  return <Kiosk key={session.shop.code} clientId={session.shop.code} slug={session.shop.slug || session.shop.code} token={session.token} onSignOut={signOut} />;
}

/* ─────────────────────────── Staff sign-in ─────────────────────────── */

function KioskSignIn({ code, onSignedIn }) {
  const [shop, setShop] = useState(null);
  const [problem, setProblem] = useState(null);
  const [lockedMsg, setLockedMsg] = useState(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code) return undefined;
    let live = true;
    api.findKiosk(code).then(r => {
      if (!live) return;
      if (r.shop) api.shopInfo(r.shop.slug).then(s => live && setShop(s)).catch(() => undefined);
      else if (r.offline) setProblem('This screen is not online. Check the Wi-Fi, then try again.');
      else setProblem(r.message || 'No kiosk is set up for this shop yet.');
    });
    return () => { live = false; };
  }, [code]);

  const type = async (v) => {
    setValue(v); setProblem(null);
    if (v.length < 6 || busy) return;
    setBusy(true);
    const r = await api.signIn(code, v);
    setBusy(false); setValue('');
    if (r.token) { onSignedIn(r); return; }
    if (r.locked) { setLockedMsg(r.message); return; }
    setProblem(r.offline ? 'This screen is not online. Check the Wi-Fi, then try again.' : r.message || 'Please try again.');
  };

  if (!code) {
    return (
      <div className="k-root k-setup">
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="k-logo-plain" />
        <p className="k-eyebrow">For the shop's staff</p>
        <h1 className="k-h1 k-serif">Open your shop's kiosk link</h1>
        <p className="k-sub">Sign in to TryOn2Buy on a laptop, go to Shop kiosk, and open the kiosk link (or scan its QR) on this screen. After that, this screen remembers your shop.</p>
      </div>
    );
  }

  return (
    <div className="k-root k-setup">
      <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="k-logo-plain" />
      <p className="k-eyebrow">For the shop's staff</p>
      <h1 className="k-h1 k-serif">{shop?.name || 'Shop kiosk'}</h1>
      <div className="k-setup-shop">
        <div>
          <div className="k-label">Shop code</div>
          <div className="k-h3 k-mono">{code}</div>
        </div>
      </div>
      <h2 className="k-h2 k-serif">Type the kiosk PIN</h2>
      <p className="k-sub">The 6-digit PIN your shop owner set in TryOn2Buy, under Shop kiosk.</p>
      {lockedMsg ? <p className="k-alert" role="alert">{lockedMsg}</p> : problem && <p className="k-alert" role="alert">{problem}</p>}
      <Digits value={value} length={6} masked />
      <NumberPad value={value} onChange={type} max={6} disabled={busy || !!lockedMsg} />
      {lockedMsg && <button type="button" className="k-btn k-quiet k-wide" onClick={() => setLockedMsg(null)}>Try again</button>}
    </div>
  );
}

/* ─────────────────────────── The kiosk ─────────────────────────── */

function Kiosk({ clientId, slug, token, onSignOut }) {
  const reduce = useReducedMotion();
  api.setKioskToken(token);
  useEffect(() => () => api.setKioskToken(null), []);
  const [shop, setShop] = useState(null);
  const [catalogue, setCatalogue] = useState({ items: [], hasMore: false, page: 1, loading: true, error: null });
  const [types, setTypes] = useState([]);
  const [colours, setColours] = useState([]);
  const [type, setType] = useState('');
  const [colour, setColour] = useState('');
  const [screen, setScreen] = useState('home'); // home | consent | number | camera | making | result | staff | thanks
  const [session, setSession] = useState(fresh);
  const [colourFor, setColourFor] = useState(null);       // a piece whose colour is being chosen
  const [note, setNote] = useState(null);
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [stillThere, setStillThere] = useState(null);     // seconds left, or null
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [staffMenu, setStaffMenu] = useState(null);       // null | 'pin' | 'menu'
  const [at, setAt] = useState(0);
  const humanUrl = useRef(null);
  const sessionRef = useRef(session);
  const running = useRef(false);
  const lastTouch = useRef(Date.now());
  const needsNumber = useRef(null);
  const gridRef = useRef(null);
  sessionRef.current = session;

  const patchPick = useCallback((key, change) => setSession(s => ({ ...s, picks: s.picks.map(p => (p.key === key ? { ...p, ...change } : p)) })), []);
  const say = useCallback((text) => setNote(text), []);
  useEffect(() => { if (!note) return undefined; const t = setTimeout(() => setNote(null), 3500); return () => clearTimeout(t); }, [note]);

  /* ── the shop and its pieces ── */
  useEffect(() => { api.shopInfo(slug).then(setShop).catch(() => undefined); }, [slug]);
  const load = useCallback(async (page, replace) => {
    setCatalogue(c => ({ ...c, loading: true, error: null }));
    try {
      const r = await api.pieces(slug, { page, dressType: type, colour });
      setCatalogue(c => ({ items: replace ? r.items : [...c.items, ...r.items.filter(i => !c.items.some(x => x.productCode === i.productCode))], hasMore: r.hasMore, page, loading: false, error: null }));
      if (r.counts && page === 1 && !type && !colour) {
        setTypes(Object.entries(r.counts.dressType ?? {}).filter(([t, n]) => n > 0 && api.isTryOnType(t)).map(([t]) => t));
        setColours(Object.entries(r.counts.colour ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c]) => c));
      }
    } catch (e) {
      setCatalogue(c => ({ ...c, loading: false, error: e.message === 'offline' ? 'offline' : 'failed' }));
    }
  }, [slug, type, colour]);
  useEffect(() => { load(1, true); }, [load]);

  /* ── online / offline ── */
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  /* ── wiping for the next shopper ── */
  const wipe = useCallback(() => {
    const s = sessionRef.current;
    if (humanUrl.current) api.forgetPhoto(humanUrl.current);
    humanUrl.current = null;
    if (s.photo?.preview) URL.revokeObjectURL(s.photo.preview);
    needsNumber.current = null;
    running.current = false;
    setSession(fresh());
    setColourFor(null); setConfirmDelete(false); setStillThere(null); setAt(0);
    setType(''); setColour('');
    gridRef.current?.scrollTo?.({ top: 0 });
  }, []);

  /* ── walk-away: 60s without a touch, then a 10s "Still there?", then wiped ── */
  useEffect(() => {
    const touch = () => { lastTouch.current = Date.now(); setStillThere(null); };
    window.addEventListener('pointerdown', touch, true);
    const tick = setInterval(() => {
      const s = sessionRef.current;
      const somebody = s.picks.length > 0 || screen !== 'home';
      if (!somebody || running.current || screen === 'camera') { lastTouch.current = Math.max(lastTouch.current, Date.now() - IDLE_MS + 1000); return; }
      const idle = Date.now() - lastTouch.current;
      if (idle < IDLE_MS) return;
      const left = STILL_THERE_S - Math.floor((idle - IDLE_MS) / 1000);
      if (left <= 0) { wipe(); setScreen('home'); lastTouch.current = Date.now(); }
      else setStillThere(left);
    }, 500);
    return () => { window.removeEventListener('pointerdown', touch, true); clearInterval(tick); };
  }, [screen, wipe]);

  /* ── fullscreen on the first touch ── */
  const goFullscreen = () => {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => undefined);
  };

  /* ── picking ── */
  const picks = session.picks;
  const isPicked = (code) => picks.some(p => p.productCode === code);
  const addPick = (piece, c) => {
    const pick = { productCode: piece.productCode, title: piece.title, variantCode: c.variantCode, colourName: c.colourName, imageUrl: c.imageUrl || piece.imageUrl, colours: piece.colours, status: 'new', url: null, liked: false, message: null };
    pick.key = keyOf(pick);
    setSession(s => (s.picks.length >= MAX_PICKS || s.picks.some(p => p.productCode === pick.productCode) ? s : { ...s, picks: [...s.picks, pick] }));
  };
  const tapPiece = (piece) => {
    goFullscreen();
    if (isPicked(piece.productCode)) { setSession(s => ({ ...s, picks: s.picks.filter(p => p.productCode !== piece.productCode) })); return; }
    if (picks.length >= MAX_PICKS) { say(`That's ${MAX_PICKS}, the most at once. Remove one to pick another.`); return; }
    if (piece.colours.length > 1) setColourFor(piece);
    else addPick(piece, piece.colours[0]);
  };

  /* ── making the try-ons: one photo, two at a time ── */
  const runQueue = useCallback(async (keys) => {
    if (running.current) return;
    running.current = true;
    try {
      const s = sessionRef.current;
      if (!humanUrl.current) {
        try { humanUrl.current = (await uploadSelfie({ apiUrl: API_URL, file: s.photo.file, folder: 'human-images' })).url ?? null; }
        catch { humanUrl.current = null; }
        if (!humanUrl.current) {
          for (const k of keys) patchPick(k, { status: navigator.onLine === false ? 'offline' : 'failed', message: 'Your photo could not be sent. Try again.' });
          return;
        }
      }
      const queue = [...keys];
      let halt = null;
      const worker = async () => {
        while (queue.length && !halt) {
          const key = queue.shift();
          const pick = sessionRef.current.picks.find(p => p.key === key);
          if (!pick) continue;
          patchPick(key, { status: 'working', message: null });
          setSession(x => ({ ...x, tries: x.tries + 1 }));
          const r = await api.generate(clientId, pick, humanUrl.current, sessionRef.current.proof);
          if (r.ok) patchPick(key, { status: 'done', url: r.url });
          else if (r.needsNumber) { patchPick(key, { status: 'new' }); halt = 'number'; }
          else if (r.resting) { patchPick(key, { status: 'resting', message: 'Try-on is resting just now. Please ask the staff.' }); halt = 'resting'; }
          else if (r.busy) { patchPick(key, { status: 'failed', message: 'A lot of try-ons just now. Wait a minute, then try again.' }); halt = 'busy'; }
          else if (r.gone) patchPick(key, { status: 'gone', message: 'This piece cannot be tried on. Ask the staff.' });
          else if (r.offline) patchPick(key, { status: 'offline', message: 'The connection dropped. We will try again.' });
          else patchPick(key, { status: 'failed', message: 'That one did not work. Try again.' });
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
      if (halt === 'resting') for (const k of queue) patchPick(k, { status: 'resting', message: 'Try-on is resting just now. Please ask the staff.' });
      if (halt === 'number') { needsNumber.current = true; setSession(x => ({ ...x, proof: null })); setScreen('number'); }
    } finally { running.current = false; }
  }, [clientId, patchPick]);

  // Back online: anything that failed on the network is tried once more by itself.
  useEffect(() => {
    if (!online) return;
    const again = sessionRef.current.picks.filter(p => p.status === 'offline').map(p => p.key);
    if (again.length && sessionRef.current.photo) runQueue(again);
  }, [online, runQueue]);

  // The first finished try-on opens the result straight away; the others keep arriving.
  const done = picks.filter(p => p.status === 'done');
  useEffect(() => { if (screen === 'making' && done.length > 0) { setAt(0); setScreen('result'); } }, [screen, done.length]);

  const startTrying = async () => {
    setScreen('consent');
    if (needsNumber.current === null && picks[0]) needsNumber.current = await api.asksForNumber(clientId, picks[0].productCode);
  };
  const afterConsent = () => setScreen(needsNumber.current && !session.proof ? 'number' : 'camera');
  const onPhoto = (photo) => {
    if (humanUrl.current) { api.forgetPhoto(humanUrl.current); humanUrl.current = null; }
    if (session.photo?.preview) URL.revokeObjectURL(session.photo.preview);
    setSession(s => ({ ...s, photo, picks: s.picks.map(p => ({ ...p, status: 'new', url: null, message: null })) }));
    setScreen('making');
    setTimeout(() => runQueue(sessionRef.current.picks.map(p => p.key)), 0);
  };
  const onProved = (token) => {
    setSession(s => ({ ...s, proof: token }));
    if (sessionRef.current.photo) { setScreen('making'); setTimeout(() => runQueue(sessionRef.current.picks.filter(p => p.status === 'new').map(p => p.key)), 0); }
    else setScreen('camera');
  };
  const retryOne = (key) => runQueue([key]);
  const anotherColour = (pick, c) => {
    if (session.tries >= MAX_TRIES) { say('That is all the try-ons for one visit. Ask the staff for more.'); return; }
    const next = { ...pick, variantCode: c.variantCode, colourName: c.colourName, imageUrl: c.imageUrl || pick.imageUrl, status: 'new', url: null, liked: false, message: null };
    next.key = keyOf(next);
    if (picks.some(p => p.key === next.key)) { const i = done.findIndex(p => p.key === next.key); if (i >= 0) setAt(i); return; }
    setSession(s => ({ ...s, picks: [...s.picks, next] }));
    setTimeout(() => runQueue([next.key]), 0);
  };
  const toggleLike = (pick) => {
    const liked = !pick.liked;
    patchPick(pick.key, { liked });
    api.like(clientId, pick.productCode, pick.variantCode, liked, session.proof);
  };
  const finish = (deleted) => { wipe(); setScreen(deleted ? 'deleted' : 'thanks'); };

  /* ── staff: hold the logo for 3 seconds ── */
  const holdTimer = useRef(null);
  const logoHold = {
    onPointerDown: () => { holdTimer.current = setTimeout(() => setStaffMenu('pin'), 3000); },
    onPointerUp: () => clearTimeout(holdTimer.current),
    onPointerLeave: () => clearTimeout(holdTimer.current),
    onPointerCancel: () => clearTimeout(holdTimer.current),
  };

  const fade = reduce ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.3 } };
  const hero = useMemo(() => catalogue.items.slice(0, 6).map(i => i.imageUrl), [catalogue.items]);
  const results = done.map(p => ({ url: p.url, title: p.title, colourName: p.colourName }));

  return (
    <div className="k-root" onContextMenu={(e) => e.preventDefault()}>
      {!online && <div className="k-offline" role="status"><WifiOff className="k-ico" /> No connection. Your try-ons will carry on when it's back.</div>}

      <AnimatePresence mode="wait">
        {screen === 'home' && (
          <motion.section key="home" className="k-screen k-home" {...fade}>
            <HomeHero images={hero} shopName={shop?.name} logoHold={logoHold} reduce={reduce} />
            <div className="k-home-body" ref={gridRef}>
              <div className="k-home-copy">
                <h1 className="k-h1 k-serif">Step in to try it on.</h1>
                <p className="k-sub">Pick up to {MAX_PICKS} pieces. One photo, and you see yourself in all of them in about 30 seconds.</p>
              </div>
              {types.length > 1 && (
                <div className="k-chips" role="radiogroup" aria-label="Type">
                  <Chip on={!type} onClick={() => setType('')}>All</Chip>
                  {types.map(t => <Chip key={t} on={type === t} onClick={() => setType(t)}>{titleCase(t)}</Chip>)}
                </div>
              )}
              {colours.length > 1 && (
                <div className="k-chips k-chips-soft" role="radiogroup" aria-label="Colour">
                  <Chip soft on={!colour} onClick={() => setColour('')}>Any colour</Chip>
                  {colours.map(c => <Chip soft key={c} on={colour === c} onClick={() => setColour(colour === c ? '' : c)}>{titleCase(c)}</Chip>)}
                </div>
              )}
              <ul className="k-grid">
                {catalogue.items.map((p, i) => (
                  <motion.li key={p.productCode} initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: reduce ? 0 : Math.min(i, 8) * 0.04 }}>
                    <button type="button" className={`k-tile ${isPicked(p.productCode) ? 'k-tile-on' : ''}`} onClick={() => tapPiece(p)} aria-pressed={isPicked(p.productCode)}>
                      <span className="k-tile-im"><TileImage src={p.imageUrl} title={p.title} />
                        {isPicked(p.productCode) && <span className="k-tick"><Check className="k-ico" /></span>}
                      </span>
                      <span className="k-tile-name">{p.title}</span>
                      <span className="k-tile-meta">{titleCase(p.dressType)}{p.colours.length > 1 ? ` · ${p.colours.length} colours` : p.colours[0]?.colourName ? ` · ${p.colours[0].colourName}` : ''}</span>
                    </button>
                  </motion.li>
                ))}
              </ul>
              {catalogue.loading && (
                <ul className="k-grid" aria-label="Loading the pieces" role="status">
                  {Array.from({ length: catalogue.items.length ? 3 : 6 }, (_, i) => <li key={i} className="k-skel shimmer" />)}
                </ul>
              )}
              {!catalogue.loading && catalogue.error && (
                <div className="k-empty">
                  <p className="k-sub">{catalogue.error === 'offline' ? 'This screen is not online just now.' : 'The pieces could not be loaded.'}</p>
                  <button type="button" className="k-btn k-quiet" onClick={() => load(1, true)}>Try again</button>
                </div>
              )}
              {!catalogue.loading && !catalogue.error && catalogue.items.length === 0 && (
                <div className="k-empty">
                  <p className="k-sub">{type || colour ? 'Nothing in this choice just now.' : 'No pieces to try on yet. Please ask the staff.'}</p>
                  {(type || colour) && <button type="button" className="k-btn k-quiet" onClick={() => { setType(''); setColour(''); }}>Show everything</button>}
                </div>
              )}
              {catalogue.hasMore && !catalogue.loading && <button type="button" className="k-btn k-quiet k-more" onClick={() => load(catalogue.page + 1, false)}>Show more</button>}
              <div className="k-tray-space" />
            </div>
            <AnimatePresence>
              {picks.length > 0 && (
                <motion.div className="k-tray" initial={reduce ? false : { y: '100%' }} animate={{ y: 0 }} exit={reduce ? undefined : { y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
                  <ul className="k-tray-picks">
                    {picks.map(p => (
                      <li key={p.key}>
                        <img src={p.imageUrl} alt="" />
                        <button type="button" className="k-tray-x" aria-label={`Remove ${p.title}`} onClick={() => setSession(s => ({ ...s, picks: s.picks.filter(x => x.key !== p.key) }))}><X className="k-ico-sm" /></button>
                      </li>
                    ))}
                    {Array.from({ length: MAX_PICKS - picks.length }, (_, i) => <li key={`e${i}`} className="k-tray-empty" aria-hidden="true" />)}
                  </ul>
                  <button type="button" className="k-btn k-primary k-grow" onClick={startTrying}>
                    {picks.length === 1 ? 'Try this one on' : `Try on all ${picks.length}`}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        )}

        {screen === 'camera' && (
          <motion.section key="camera" className="k-screen" {...fade}>
            <KioskCamera onPhoto={onPhoto} onCancel={() => setScreen(session.photo ? 'result' : 'home')} />
          </motion.section>
        )}

        {screen === 'number' && (
          <motion.section key="number" className="k-screen" {...fade}>
            <NumberStep clientId={clientId} onProved={onProved} onCancel={() => setScreen('home')} pick={picks[0]} />
          </motion.section>
        )}

        {screen === 'making' && (
          <motion.section key="making" className="k-screen k-making" {...fade}>
            <Making photo={session.photo} picks={picks} onRetry={retryOne} onCancel={() => setConfirmDelete(true)} reduce={reduce} />
          </motion.section>
        )}

        {screen === 'result' && (
          <motion.section key="result" className="k-screen k-result" {...fade}>
            <Result
              picks={picks} done={done} at={Math.min(at, Math.max(0, done.length - 1))} setAt={setAt} photo={session.photo}
              onLike={toggleLike} onColour={anotherColour} onRetry={retryOne} reduce={reduce}
              qr={results.length ? looksLink(results, shop?.name) : null}
              onStaff={() => setScreen('staff')} onDelete={() => setConfirmDelete(true)} onDone={() => finish(false)}
              onRetake={() => setScreen('camera')}
            />
          </motion.section>
        )}

        {screen === 'staff' && (
          <motion.section key="staff" className="k-screen k-staff" {...fade}>
            <StaffList picks={picks.filter(p => p.status === 'done')} onBack={() => setScreen('result')} />
          </motion.section>
        )}

        {(screen === 'thanks' || screen === 'deleted') && (
          <motion.section key="thanks" className="k-screen k-thanks" {...fade}>
            <Thanks deleted={screen === 'deleted'} onHome={() => setScreen('home')} reduce={reduce} />
          </motion.section>
        )}
      </AnimatePresence>

      {/* ── sheets ── */}
      <Sheet open={!!colourFor} onClose={() => setColourFor(null)} reduce={reduce}>
        {colourFor && (
          <>
            <p className="k-eyebrow">{colourFor.title}</p>
            <h2 className="k-h2 k-serif">Which colour?</h2>
            <div className="k-colour-grid">
              {colourFor.colours.map(c => (
                <button key={c.variantCode} type="button" className="k-colour" onClick={() => { addPick(colourFor, c); setColourFor(null); }}>
                  <span className="k-colour-im"><TileImage src={c.imageUrl || colourFor.imageUrl} title={colourFor.title} /></span>
                  <span className="k-colour-name"><i style={{ background: c.colourHex || '#ccc' }} />{c.colourName || 'This colour'}</span>
                </button>
              ))}
            </div>
            <button type="button" className="k-btn k-quiet k-wide" onClick={() => setColourFor(null)}>Not this one</button>
          </>
        )}
      </Sheet>

      <Sheet open={screen === 'consent'} onClose={() => setScreen('home')} reduce={reduce}>
        <div className="k-consent-picks">
          {picks.map(p => <img key={p.key} src={p.imageUrl} alt={p.title} />)}
        </div>
        <h2 className="k-h2 k-serif">Before we take your photo</h2>
        <ul className="k-points">
          <li><b>What we take</b><span>One photo of you, head to toe.</span></li>
          <li><b>What it's for</b><span>Only to show you in the pieces you picked.</span></li>
          <li><b>When it goes</b><span>Your photo is removed when you finish, tap Delete, or walk away. Your try-on pictures stay with the shop.</span></li>
        </ul>
        <div className="k-row">
          <button type="button" className="k-btn k-quiet" onClick={() => setScreen('home')}>Not now</button>
          <button type="button" className="k-btn k-primary k-grow" onClick={afterConsent}>Take my photo</button>
        </div>
      </Sheet>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} reduce={reduce}>
        <h2 className="k-h2 k-serif">Delete your photos now?</h2>
        <p className="k-sub">Your photo is removed and this screen starts fresh for the next person. Try-ons already made stay with the shop.</p>
        <div className="k-row">
          <button type="button" className="k-btn k-quiet" onClick={() => setConfirmDelete(false)}>Keep looking</button>
          <button type="button" className="k-btn k-primary k-grow" onClick={() => finish(true)}>Delete my photos</button>
        </div>
      </Sheet>

      <Sheet open={stillThere !== null} onClose={() => setStillThere(null)} reduce={reduce}>
        <h2 className="k-h2 k-serif">Still there?</h2>
        <p className="k-sub">This screen clears your photos in {stillThere} seconds so the next person can start.</p>
        <button type="button" className="k-btn k-primary k-wide" onClick={() => { lastTouch.current = Date.now(); setStillThere(null); }}>I'm still here</button>
      </Sheet>

      <Sheet open={!!staffMenu} onClose={() => setStaffMenu(null)} reduce={reduce}>
        {staffMenu === 'pin' && <StaffPin token={token} onOk={() => setStaffMenu('menu')} onCancel={() => setStaffMenu(null)} onSignedOut={() => { wipe(); onSignOut(); }} />}
        {staffMenu === 'menu' && (
          <>
            <p className="k-eyebrow">Staff</p>
            <h2 className="k-h2 k-serif">Kiosk settings</h2>
            <div className="k-stack">
              <button type="button" className="k-btn k-primary k-wide" onClick={() => setStaffMenu(null)}>Back to the kiosk</button>
              <button type="button" className="k-btn k-quiet k-wide" onClick={() => { wipe(); setScreen('home'); setStaffMenu(null); }}>Clear this shopper</button>
              <button type="button" className="k-btn k-quiet k-wide" onClick={() => { document.exitFullscreen?.().catch(() => undefined); setStaffMenu(null); }}>Leave fullscreen</button>
              <button type="button" className="k-btn k-quiet k-wide" onClick={() => { wipe(); onSignOut(); }}>Lock this screen</button>
            </div>
          </>
        )}
      </Sheet>

      <AnimatePresence>
        {note && (
          <motion.div className="k-toast" role="status" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{note}</motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────────────────── Pieces of the screen ─────────────────────────── */

function Chip({ on, soft, onClick, children }) {
  return <button type="button" role="radio" aria-checked={on} className={`k-chip ${soft ? 'k-chip-soft' : ''} ${on ? 'k-chip-on' : ''}`} onClick={onClick}>{children}</button>;
}

function TileImage({ src, title }) {
  const [broken, setBroken] = useState(!src);
  if (broken) return <span className="k-tile-missing k-serif">{title}</span>;
  return <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} />;
}

function HomeHero({ images, shopName, logoHold, reduce }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (images.length < 2 || reduce) return undefined;
    const t = setInterval(() => setI(n => (n + 1) % images.length), 5000);
    return () => clearInterval(t);
  }, [images.length, reduce]);
  return (
    <div className="k-hero">
      <AnimatePresence>
        {images[i] && (
          <motion.img key={images[i]} src={images[i]} alt="" className="k-hero-im"
            initial={reduce ? false : { opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }} />
        )}
      </AnimatePresence>
      <button type="button" className="k-logo" aria-label="TryOn2Buy" {...logoHold}>
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" draggable={false} />
      </button>
      {shopName && <span className="k-hero-tag">{shopName}</span>}
    </div>
  );
}

function Sheet({ open, onClose, reduce, children }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="k-sheet-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <motion.div className="k-sheet" role="dialog" aria-modal="true"
            initial={reduce ? false : { y: '100%' }} animate={{ y: 0 }} exit={reduce ? undefined : { y: '100%' }} transition={{ type: 'spring', stiffness: 280, damping: 32 }}>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function NumberStep({ clientId, onProved, onCancel, pick }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(null);
  const send = async () => {
    setBusy(true); setSaid(null);
    try { await api.sendCode(clientId, phone); setSent(true); setCode(''); } catch (e) { setSaid(e.message); } finally { setBusy(false); }
  };
  const check = async () => {
    setBusy(true); setSaid(null);
    try { const t = await api.checkCode(clientId, phone, code); onProved(t); } catch (e) { setSaid(e.message); setCode(''); } finally { setBusy(false); }
  };
  return (
    <div className="k-number">
      {pick && <img src={pick.imageUrl} alt="" className="k-number-im" />}
      <p className="k-eyebrow">This shop asks for your WhatsApp number</p>
      <h2 className="k-h2 k-serif">{sent ? 'Type the 6-digit code' : 'Your WhatsApp number'}</h2>
      <p className="k-sub">{sent ? `We sent it to ${phone.replace(/(\d{5})(\d{5})/, '$1 $2')} on WhatsApp.` : 'We send a code to check it is yours. The shop sees which pieces you liked.'}</p>
      {sent ? <Digits value={code} length={6} /> : <Digits value={phone} length={10} group={5} />}
      {said && <p className="k-alert" role="alert">{said}</p>}
      <NumberPad value={sent ? code : phone} onChange={sent ? setCode : setPhone} max={sent ? 6 : 10} disabled={busy} />
      <div className="k-row">
        <button type="button" className="k-btn k-quiet" onClick={sent ? () => { setSent(false); setSaid(null); } : onCancel} disabled={busy}>{sent ? 'Change number' : 'Back'}</button>
        {sent
          ? <button type="button" className="k-btn k-primary k-grow" onClick={check} disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Continue'}</button>
          : <button type="button" className="k-btn k-primary k-grow" onClick={send} disabled={busy || phone.length !== 10}>{busy ? 'Sending…' : 'Send the code'}</button>}
      </div>
    </div>
  );
}

function StaffPin({ token, onOk, onCancel, onSignedOut }) {
  const [v, setV] = useState('');
  const [said, setSaid] = useState(null);
  const [busy, setBusy] = useState(false);
  const type = async (x) => {
    setV(x); setSaid(null);
    if (x.length < 6 || busy) return;
    setBusy(true);
    const r = await api.checkStaffPin(token, x);
    setBusy(false); setV('');
    if (r.ok) onOk();
    else if (r.signedOut) onSignedOut();
    else setSaid(r.offline ? 'This screen is not online. Try again in a moment.' : r.message || 'Please try again.');
  };
  return (
    <>
      <p className="k-eyebrow">Staff only</p>
      <h2 className="k-h2 k-serif">Type the kiosk PIN</h2>
      {said && <p className="k-alert" role="alert">{said}</p>}
      <Digits value={v} length={6} masked />
      <NumberPad value={v} onChange={type} max={6} disabled={busy} />
      <button type="button" className="k-btn k-quiet k-wide" onClick={onCancel}>Cancel</button>
    </>
  );
}

const statusLine = (p) => (
  p.status === 'working' ? 'Putting it on you…'
    : p.status === 'done' ? 'Ready'
    : p.status === 'new' ? 'Waiting its turn'
    : p.message || 'Not ready'
);

function Making({ photo, picks, onRetry, onCancel, reduce }) {
  const total = picks.length;
  const ready = picks.filter(p => p.status === 'done').length;
  const [pct, setPct] = useState(4);
  useEffect(() => {
    if (reduce) return undefined;
    const t = setInterval(() => setPct(p => Math.min(92, p + (92 - p) * 0.06)), 600);
    return () => clearInterval(t);
  }, [reduce]);
  const lead = picks.find(p => p.status === 'working') || picks[0];
  return (
    <>
      <div className="k-making-photo">
        {photo && <img src={photo.preview} alt="Your photo" className="k-making-me" />}
        {lead && <div className="k-wash" style={{ '--p': `${pct}%`, '--wash': lead.colours?.find(c => c.variantCode === lead.variantCode)?.colourHex || '#c9a46a' }} />}
        <span className="k-hero-tag k-tag-left">Your photo</span>
      </div>
      <div className="k-making-panel">
        <h2 className="k-h2 k-serif">Putting it on you</h2>
        <p className="k-sub">About 30 seconds. The first one opens as soon as it's ready.</p>
        <div className="k-bar"><i style={{ width: `${Math.max(pct, (ready / Math.max(total, 1)) * 100)}%` }} /></div>
        <ul className="k-queue">
          {picks.map(p => (
            <li key={p.key} className={`k-q k-q-${p.status}`}>
              <img src={p.imageUrl} alt="" />
              <div className="k-q-text">
                <div className="k-q-title">{p.title}</div>
                <div className="k-q-line">{p.colourName ? `${p.colourName} · ` : ''}{statusLine(p)}</div>
              </div>
              {['failed', 'offline'].includes(p.status) && <button type="button" className="k-btn k-quiet k-btn-sm" onClick={() => onRetry(p.key)}><RefreshCw className="k-ico-sm" /> Try again</button>}
            </li>
          ))}
        </ul>
        <button type="button" className="k-btn k-text" onClick={onCancel}>Stop and delete my photos</button>
      </div>
    </>
  );
}

function Result({ picks, done, at, setAt, photo, onLike, onColour, onRetry, reduce, qr, onStaff, onDelete, onDone, onRetake }) {
  const [comparing, setComparing] = useState(false);
  const pending = picks.filter(p => p.status !== 'done');
  const cur = done[at];
  if (!cur) {
    return (
      <div className="k-empty k-empty-tall">
        <h2 className="k-h2 k-serif">Nothing ready yet</h2>
        <ul className="k-queue">{pending.map(p => (
          <li key={p.key} className={`k-q k-q-${p.status}`}><img src={p.imageUrl} alt="" /><div className="k-q-text"><div className="k-q-title">{p.title}</div><div className="k-q-line">{statusLine(p)}</div></div>
            {['failed', 'offline'].includes(p.status) && <button type="button" className="k-btn k-quiet k-btn-sm" onClick={() => onRetry(p.key)}>Try again</button>}
          </li>))}</ul>
        <div className="k-row"><button type="button" className="k-btn k-quiet" onClick={onRetake}>Retake photo</button><button type="button" className="k-btn k-primary k-grow" onClick={onDone}>I'm done</button></div>
      </div>
    );
  }
  const others = (cur.colours || []).filter(c => c.colourName !== cur.colourName);
  const go = (d) => { const n = at + d; if (n >= 0 && n < done.length) { setComparing(false); setAt(n); } };
  return (
    <>
      <div className="k-viewer">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={cur.key} className="k-viewer-card"
            drag={reduce ? false : 'x'} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.6}
            onDragEnd={(_, info) => { if (info.offset.x < -90) go(1); else if (info.offset.x > 90) go(-1); }}
            initial={reduce ? false : { opacity: 0, filter: 'blur(14px)', scale: 1.02 }} animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.6 }}>
            <img src={comparing && photo ? photo.preview : cur.url} alt={`${cur.title}, on you`} draggable={false} />
          </motion.div>
        </AnimatePresence>
        <span className="k-hero-tag">{at + 1} of {done.length}{pending.some(p => ['working', 'new'].includes(p.status)) ? ' · more coming' : ''}</span>
        {photo && (
          <button type="button" className="k-compare" onPointerDown={() => setComparing(true)} onPointerUp={() => setComparing(false)} onPointerLeave={() => setComparing(false)} onPointerCancel={() => setComparing(false)}>
            {comparing ? 'Your photo' : 'Hold to compare'}
          </button>
        )}
        <button type="button" className={`k-heart ${cur.liked ? 'k-heart-on' : ''}`} onClick={() => onLike(cur)} aria-pressed={cur.liked} aria-label={cur.liked ? 'Liked' : 'Like this one'}>
          <Heart className="k-ico-lg" />
        </button>
      </div>
      <div className="k-result-body">
        <div className="k-thumbs" aria-label="Your try-ons">
          {done.map((p, i) => (
            <button key={p.key} type="button" className={`k-thumb ${i === at ? 'k-thumb-on' : ''}`} onClick={() => { setComparing(false); setAt(i); }} aria-label={`Show ${p.title}`}>
              <img src={p.url} alt="" />{p.liked && <Heart className="k-thumb-heart" />}
            </button>
          ))}
          {pending.filter(p => ['working', 'new'].includes(p.status)).map(p => (
            <span key={p.key} className="k-thumb k-thumb-wait" aria-label={`${p.title}, on its way`}><img src={p.imageUrl} alt="" /><i /></span>
          ))}
          {pending.filter(p => ['failed', 'offline'].includes(p.status)).map(p => (
            <button key={p.key} type="button" className="k-thumb k-thumb-fail" onClick={() => onRetry(p.key)} aria-label={`Try ${p.title} again`}><img src={p.imageUrl} alt="" /><RefreshCw className="k-thumb-retry" /></button>
          ))}
        </div>
        {pending.some(p => ['failed', 'offline', 'resting', 'gone'].includes(p.status)) && (
          <ul className="k-notes" aria-label="Not ready">
            {pending.filter(p => ['failed', 'offline', 'resting', 'gone'].includes(p.status)).map(p => (
              <li key={p.key} className={`k-q-${p.status}`}><span className="k-notes-title">{p.title}</span><span className="k-q-line">{p.message}</span></li>
            ))}
          </ul>
        )}
        <div className="k-result-info">
          <div>
            <h2 className="k-h2 k-serif">{cur.title}</h2>
            {cur.colourName && <p className="k-sub">{cur.colourName}</p>}
            {others.length > 0 && (
              <div className="k-swatches">
                <span className="k-label">Another colour</span>
                {others.slice(0, 5).map(c => (
                  <button key={c.variantCode} type="button" className="k-swatch" onClick={() => onColour(cur, c)} aria-label={`Try ${c.colourName}`}>
                    <i style={{ background: c.colourHex || '#ccc' }} />
                  </button>
                ))}
              </div>
            )}
          </div>
          {qr && (
            <div className="k-qr">
              <KioskQr text={qr} size={360} />
              <p>Scan to take them home</p>
            </div>
          )}
        </div>
        <div className="k-row k-result-actions">
          <button type="button" className="k-btn k-quiet k-grow" onClick={onStaff}>Call staff</button>
          <button type="button" className="k-btn k-primary k-grow" onClick={onDone}>I'm done</button>
        </div>
        <button type="button" className="k-btn k-text" onClick={onDelete}>Delete my photos now</button>
      </div>
    </>
  );
}

function StaffList({ picks, onBack }) {
  const hearted = picks.filter(p => p.liked);
  const list = hearted.length ? hearted : picks;
  return (
    <div className="k-staff-in">
      <p className="k-eyebrow k-light">Show this to the staff</p>
      <h1 className="k-h1 k-serif">Please bring these</h1>
      <ol className="k-staff-list">
        {list.map((p, n) => (
          <li key={p.key}>
            <span className="k-staff-n">{n + 1}</span>
            <img src={p.imageUrl} alt="" />
            <div>
              <div className="k-h3 k-serif">{p.title}</div>
              {p.colourName && <div className="k-sub k-light">{p.colourName}</div>}
              <div className="k-mono k-staff-code">{p.productCode}</div>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="k-btn k-quiet-dark k-wide" onClick={onBack}>Back to my try-ons</button>
    </div>
  );
}

function Thanks({ deleted, onHome, reduce }) {
  const [left, setLeft] = useState(10);
  useEffect(() => {
    const t = setInterval(() => setLeft(n => n - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left <= 0) onHome(); }, [left, onHome]);
  const r = 80, len = 2 * Math.PI * r;
  return (
    <div className="k-thanks-in">
      <h2 className="k-h1 k-serif">{deleted ? 'Your photos are deleted.' : 'Thank you for trying.'}</h2>
      <p className="k-sub">{deleted ? 'This screen is ready for the next person.' : 'Your photo is removed from this screen. Scan the code next time to take your looks home.'}</p>
      <div className="k-ring" aria-label={`Starting again in ${left} seconds`}>
        <svg viewBox="0 0 180 180"><circle cx="90" cy="90" r={r} className="k-ring-bg" /><circle cx="90" cy="90" r={r} className="k-ring-fg" style={{ strokeDasharray: len, strokeDashoffset: reduce ? 0 : len * (1 - left / 10) }} /></svg>
        <span>{Math.max(left, 0)}</span>
      </div>
      <button type="button" className="k-btn k-quiet" onClick={onHome}>Start now</button>
    </div>
  );
}
