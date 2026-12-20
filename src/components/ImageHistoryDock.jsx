import React, { useState, useEffect, useRef } from 'react';
import { Trash2, X, Shirt } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion, useMotionValue, animate } from 'framer-motion';
import ConfirmDialog from './ConfirmDialog';
import { useEscape } from '../utils/useEscape';
import ThumbWithFallback from './ThumbWithFallback';
import { createPhotoDock, toPreview } from '../utils/photoDock';
import HowItWorks from './ui/HowItWorks';

/** How often a shared dock asks the server what the other devices have been doing. */
const SHARED_POLL_MS = 10000;

/**
 * Why every button in here greys out while something is being generated.
 *
 * The dock still opens and both tabs still browse -- somebody waiting on a generation is
 * exactly who wants to look at what to try next. What is refused is APPLYING a change, because
 * swapping the photograph or the garment out from under a generation already in flight
 * produces a result belonging to a pair of inputs nobody ever chose together.
 */
const BUSY_HINT = 'Wait for the current try-on to finish, then pick another.';

/**
 * @param {object}  props
 * @param {object}  [props.dock]    which dock to show. Defaults to this browser's own, so the
 *                                  shopper pages behave exactly as they always have;
 *                                  VendorTryon passes the account's shared dock instead.
 * @param {function}[props.onPickGarment]  called with a garment when somebody picks one out
 *                                         of the "Tried On" tab. That tab exists only on a
 *                                         shared dock: it lists the shop's clothes customers
 *                                         have actually tried, so whoever is serving someone
 *                                         can see what has been tried today -- on any device,
 *                                         by any colleague -- and open the same garment.
 * @param {boolean} [props.busy]   true while the page is generating, modifying an outfit or
 *                                 changing a background. The dock still OPENS and both tabs
 *                                 still browse -- somebody waiting on a generation is exactly
 *                                 who wants to look at what to try next. What it stops is
 *                                 APPLYING anything: swapping the photograph or the garment
 *                                 out from under a generation already in flight would produce
 *                                 a result belonging to inputs nobody chose together.
 * @param {function}[props.onPick]  called with the chosen photograph when somebody picks one.
 * @param {string}  [props.currentPhotoId]  the photograph already in this page's slot, so the
 *                                  list can leave it out. On a shared dock this is the ONLY
 *                                  thing that should be hidden -- the account's isActive flag
 *                                  belongs to whichever device picked last, not to this one.
 *                                  This is the ONLY way a shared dock reaches the page: the
 *                                  list keeps itself current across devices by polling, but
 *                                  nothing it learns is allowed to change what the page is
 *                                  working on until a person chooses it. Swapping a
 *                                  photograph out from under someone mid-session because a
 *                                  colleague picked a different one on another device is the
 *                                  thing this arrangement exists to prevent.
 */
export default function ImageHistoryDock({ dock, onPick, onPickGarment, currentPhotoId = null, busy = false, inline = false }) {
  // Created once. A new dock object on every render would restart polling continuously.
  const [activeDock] = useState(() => dock || createPhotoDock({ shared: false }));
  const EXPIRY_MS = activeDock.expiryMs;
  const [history, setHistory] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  useEscape(isModalOpen, () => setIsModalOpen(false));

  /**
   * A promise-shaped replacement for window.confirm.
   *
   * The handlers below were written against confirm(), which BLOCKS and returns a boolean. A
   * rendered dialog cannot block, so the question goes into state and the promise it returns
   * settles when a button is pressed. Every call site then reads exactly as it did --
   * `const ok = await ask(...)` where it was `const ok = confirm(...)` -- instead of turning
   * three straightforward handlers into callback chains.
   */
  const [confirmState, setConfirmState] = useState(null);
  const ask = (question) => new Promise((resolve) => setConfirmState({ ...question, resolve }));
  const settleConfirm = (answer) => {
    setConfirmState((current) => { current?.resolve(answer); return null; });
  };
  const [now, setNow] = useState(Date.now());
  const [garments, setGarments] = useState([]);
  const [tab, setTab] = useState('photos');

  // Ticks the countdown, and refreshes when something needs it.
  //
  // A shared dock refreshes on every tick regardless: the reason it exists is that another
  // device may have added or removed a photograph, and nothing local would ever tell us.
  useEffect(() => {
    const int = setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);

      // A shared dock is refreshed by the facade's own poll, which announces to everything
      // subscribed -- this badge and the page's selected photograph together. Polling again
      // here would double the requests and still leave the two able to disagree.
      if (activeDock.shared) return;
      if (history.some(img => currentTime - img.lastUsedAt > EXPIRY_MS)) fetchHistory();
    }, SHARED_POLL_MS);
    return () => clearInterval(int);
  }, [history, activeDock]);

  /**
   * The shop's tried-on garments. Returns nothing at all on a local dock, so the shopper
   * pages are untouched by this and never render the tab.
   */
  const fetchGarments = async () => {
    try {
      // No guard on activeDock.shared here on purpose. A local dock's garments() returns an
      // empty list of its own accord, so this stays structurally identical to fetchHistory --
      // always awaiting before it touches state, never setting state synchronously.
      const next = await activeDock.garments();
      setGarments(next);
    } catch (e) {
      console.warn('fetchGarments failed', e);
    }
  };

  const fetchHistory = async () => {
    try {
      const records = await activeDock.list();

      // A local entry is a File and needs an object URL; a shared one is already a URL on
      // the server. toPreview says which, and whether it is ours to revoke afterwards.
      const withUrls = records
        .map(r => { const { url, revoke } = toPreview(r); return { ...r, previewUrl: url, ownsPreview: revoke }; })
        .filter(r => r.previewUrl !== null);

      setHistory(prev => {
        // Only revoke URLs we created. Revoking a server URL would blank the image.
        prev.forEach(h => { if (h.ownsPreview && h.previewUrl) URL.revokeObjectURL(h.previewUrl); });
        return withUrls;
      });
    } catch (e) {
      console.warn("fetchHistory failed", e);
    }
  };

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      history.forEach(h => {
        if (h.ownsPreview && h.previewUrl) URL.revokeObjectURL(h.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    fetchHistory();
    // fetchGarments awaits the dock before it touches state, exactly as fetchHistory does;
    // the rule only spots the difference because this one sets a value while that one uses
    // the updater form. Nothing is set synchronously, so no cascading render is possible.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchGarments();
    const unsubscribe = activeDock.subscribe(() => {
      // Small delay to let IndexedDB settle
      setTimeout(() => { fetchHistory(); fetchGarments(); }, 50);
    });
    return () => unsubscribe();
  }, [activeDock]);

  const handlePromote = async (id) => {
    if (busy) return;
    const chosen = await activeDock.activate(id);
    setIsModalOpen(false);
    if (activeDock.shared) fetchHistory();
    // Hand it to the page. On a shared dock this is the moment the photograph lands in the
    // upload slot; activate() also records it as the shop's starting point for a device
    // opened later, which is a different thing from changing a page already in use.
    if (chosen && typeof onPick === 'function') onPick(chosen);
  };

  const handleDelete = async (id) => {
    if (busy) return;

    const first = await activeDock.remove(id);

    /**
     * Somebody is being fitted with this photograph on another device.
     *
     * Asked rather than refused, the same way removing an outfit is -- it is the shop's dock
     * and the shop's decision. But a photograph is not an outfit: deleting it takes away the
     * customer somebody is serving, along with their try-ons. That deserves a sentence
     * saying so before it happens, which is what was missing.
     *
     * On a local dock this branch is unreachable: one browser, no other device.
     */
    if (first?.inUse) {
      const goAhead = await ask({
        title: 'Someone is being fitted with this photo right now',
        lines: [
          'They are on another device, and deleting it takes the photo off their screen along with the try-ons made from it.',
          'They can pick a photo again and carry on — nothing stops mid-way.'
        ],
        confirmLabel: 'Delete anyway',
        cancelLabel: 'Leave it'
      });
      if (!goAhead) return;
      await activeDock.remove(id, { force: true });
    }

    // the local dock repaints via its event; the shared one has nothing to listen to
    if (activeDock.shared) fetchHistory();
  };

  /**
   * Hide the photograph THIS page is working with -- not the one the account calls active.
   *
   * The dock has always hidden the active photograph, and on a browser's own dock that is
   * right: "active" there means "the one in the slot on this screen", so listing it again
   * would offer somebody the picture they are already looking at.
   *
   * On a SHARED dock the word means something else. isActive is one flag for the whole
   * account, set by whichever device last picked or added. The other device is not using
   * that photograph -- it has an empty slot and no way to reach the photograph except
   * through this list -- so hiding it there hid the only copy.
   *
   * The effect was the whole feature failing in its most ordinary case: a shop takes ONE
   * photograph of a customer on the phone, it becomes the account's active one, and the
   * tablet shows no dock at all. Not a stale list -- no button, nothing to open. It only
   * started working once a SECOND photograph existed, which is why it looked like the dock
   * was not syncing when the sync had been correct the whole time.
   *
   * So: shared docks hide the photograph this page has in its slot (which is nothing, on a
   * device that has not picked yet), and local docks keep the old meaning exactly.
   */
  const inactiveHistory = activeDock.shared
    ? history.filter(h => h.id !== currentPhotoId)
    : history.filter(h => !h.isActive);

  // On a local dock garments is always empty, so this reduces to exactly the old condition
  // and the shopper pages behave as they always have.
  const hasSomethingToShow = inactiveHistory.length > 0 || garments.length > 0;
  const showTabs = activeDock.shared;

  const handlePickGarment = (garment) => {
    if (busy) return;
    setIsModalOpen(false);
    if (typeof onPickGarment === 'function') onPickGarment(garment);
  };

  /**
   * Erases the try-ons that put this garment on the list, which is what takes it off.
   *
   * Confirmed first, and worded so the consequence is on the button rather than in a
   * paragraph nobody reads: this is shared and permanent, and a colleague on another device
   * loses the same history.
   */
  const handleDeleteGarment = async (garment) => {
    if (busy) return;
    const count = garment.tryOnCount;
    const ok = await ask({
      title: `Remove “${garment.title}” from Outfits Tried?`,
      lines: [
        `This clears ${count} try-on ${count === 1 ? 'image' : 'images'} made with it, for everyone in the shop.`,
        'Nothing leaves your gallery: the outfit stays in your catalogue, and any try-on you saved to it is kept.',
        'You can try this outfit on again any time.'
      ],
      confirmLabel: 'Clear it',
      cancelLabel: 'Keep it'
    });
    if (!ok) return;
    try {
      const first = await activeDock.removeGarment(garment.id);

      /**
       * Somebody is wearing it on another device.
       *
       * Asked again rather than refused, because a shop must be able to clear its own list --
       * but the first confirmation said "for everyone in the shop" without knowing that
       * "everyone" included a colleague mid-customer. This is the sentence that was missing.
       */
      if (first?.inUse) {
        const goAhead = await ask({
          title: `Someone is trying “${garment.title}” on right now`,
          lines: [
            'They are on another device. Removing it now takes away the try-ons they are looking at.',
            'They can carry on and generate again — nothing stops mid-way — but what is already on their screen will go.'
          ],
          confirmLabel: 'Remove anyway',
          cancelLabel: 'Leave it'
        });
        if (!goAhead) return;
        await activeDock.removeGarment(garment.id, { force: true });
      }

      fetchGarments();
    } catch (e) {
      console.warn('removeGarment failed', e);
    }
  };

  const sinceLabel = (iso) => {
    const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    return hrs < 24 ? `${hrs}h ago` : `${Math.round(hrs / 24)}d ago`;
  };

  const confirmDialog = (
    <ConfirmDialog
      open={!!confirmState}
      title={confirmState?.title}
      lines={confirmState?.lines}
      confirmLabel={confirmState?.confirmLabel}
      cancelLabel={confirmState?.cancelLabel}
      onConfirm={() => settleConfirm(true)}
      onCancel={() => settleConfirm(false)}
    />
  );

  const reduceMotion = useReducedMotion();
  const [landed, setLanded] = useState(0);
  useEffect(() => {
    const onLand = () => setLanded((n) => n + 1);
    window.addEventListener('tryon:dock-landed', onLand);
    return () => window.removeEventListener('tryon:dock-landed', onLand);
  }, []);
  const spring = reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 };
  const cardMotion = {
    layout: !reduceMotion,
    initial: reduceMotion ? false : { opacity: 0, scale: 0.92 },
    animate: { opacity: 1, scale: 1 },
    exit: reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.9, transition: { duration: 0.18 } },
    transition: spring,
  };
  const minsLeft = (img) => Math.min(Math.round(EXPIRY_MS / 60000), Math.ceil(Math.max(0, EXPIRY_MS - (now - img.lastUsedAt)) / 60000));
  // On a shared dock "active" is the photo some device picked last -- shown, never hidden.
  const inUse = (img) => activeDock.shared && img.isActive;

  /** One photo: the picture, its time left, and two plain actions underneath. */
  const renderPhoto = (img, idx) => (
    <motion.li key={img.id} {...cardMotion} className="flex flex-col rounded-lg border border-line bg-white overflow-hidden">
      <button type="button" onClick={() => handlePromote(img.id)} disabled={busy} title={busy ? BUSY_HINT : 'Use this photo'}
        className="relative aspect-[3/4] bg-soft overflow-hidden group disabled:cursor-not-allowed">
        <ThumbWithFallback src={img.previewUrl} alt={`Photo ${idx + 1}`} label="Photo gone" />
        {inUse(img) ? (
          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-ink px-1.5 py-0.5 text-[12px] font-medium text-white">
            <span className="size-1.5 rounded-full bg-[#4ade80]" /> In use
          </span>
        ) : (
          <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[12px] font-medium text-ink tabular-nums">{minsLeft(img)} min</span>
        )}
        {!busy && <span className="absolute inset-0 bg-ink/0 group-hover:bg-ink/10 transition-colors" />}
      </button>
      <div className="flex items-center justify-between gap-1 pl-2 pr-1 py-1">
        <span className="min-w-0 text-[12px] leading-tight text-muted">
          {activeDock.shared ? `${(img.results || []).length} try-on${(img.results || []).length === 1 ? '' : 's'}` : `Photo ${idx + 1}`}
        </span>
        <span className="flex items-center">
          <button type="button" onClick={() => handlePromote(img.id)} disabled={busy} title={busy ? BUSY_HINT : undefined}
            className="h-9 px-3 rounded-md text-[13px] font-medium text-ink hover:bg-paper disabled:opacity-40">Use</button>
          <button type="button" onClick={() => handleDelete(img.id)} disabled={busy} aria-label="Delete this photo" title={busy ? BUSY_HINT : 'Delete'}
            className="size-9 grid place-items-center rounded-md text-muted hover:text-accent-dark hover:bg-paper disabled:opacity-40"><Trash2 className="w-4 h-4" /></button>
        </span>
      </div>
    </motion.li>
  );

  /** One outfit tried here, laid out like a photo card. */
  const renderGarment = (g) => (
    <motion.li key={g.id} {...cardMotion} className="flex flex-col rounded-lg border border-line bg-white overflow-hidden">
      <button type="button" onClick={() => handlePickGarment(g)} disabled={busy} title={busy ? BUSY_HINT : 'Try this outfit'}
        className="relative aspect-[3/4] bg-soft overflow-hidden disabled:cursor-not-allowed">
        <ThumbWithFallback src={g.imageUrl} alt={g.title} label="Outfit image gone" icon={Shirt} />
        <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[12px] font-medium text-ink tabular-nums">
          {g.tryOnCount} {g.tryOnCount === 1 ? 'try-on' : 'try-ons'}
        </span>
      </button>
      <div className="px-2 pt-1.5">
        <p className="text-[12.5px] font-medium text-ink truncate">{g.title}</p>
        <p className="text-[11.5px] text-muted">{sinceLabel(g.lastTriedAt)}</p>
      </div>
      <div className="flex items-center justify-between px-1 pb-1">
        <button type="button" onClick={() => handlePickGarment(g)} disabled={busy} title={busy ? BUSY_HINT : undefined}
          className="h-7 px-2 rounded text-[12.5px] font-medium text-ink hover:bg-paper disabled:opacity-40">Try this</button>
        <button type="button" onClick={() => handleDeleteGarment(g)} disabled={busy} aria-label={`Clear ${g.title}`} title={busy ? BUSY_HINT : 'Clear'}
          className="size-9 grid place-items-center rounded-md text-muted hover:text-accent-dark hover:bg-paper disabled:opacity-40"><Trash2 className="w-4 h-4" /></button>
      </div>
    </motion.li>
  );

  const emptyNote = (text) => (
    <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-[12.5px] text-muted">{text}</p>
  );

  const photoGrid = (cols) => inactiveHistory.length === 0
    ? emptyNote(showTabs ? 'No other photos right now. A photo taken on any device of this account shows up here.' : 'No recent photos yet.')
    : (
      <motion.ul layout={!reduceMotion} className={`grid ${cols} gap-2.5`}>
        <AnimatePresence initial={false} mode="popLayout">
          {inactiveHistory.map((img, i) => renderPhoto(img, i))}
        </AnimatePresence>
      </motion.ul>
    );

  const garmentGrid = (cols) => garments.length === 0
    ? emptyNote('An outfit shows up here once someone tries it on.')
    : (
      <motion.ul layout={!reduceMotion} className={`grid ${cols} gap-2.5`}>
        <AnimatePresence initial={false} mode="popLayout">
          {garments.map((g) => renderGarment(g))}
        </AnimatePresence>
      </motion.ul>
    );

  /**
   * The dock as a visible column (the in-store fitting screen on a laptop). The same lists and
   * the same handlers as the pop-up below; only the drawing differs, so the shared-dock rules
   * (in-use questions, busy lock, polling) are unchanged.
   */
  // Before the inline return below: hooks run on every render, in the same order.
  const drag = useMovableBubble(reduceMotion);

  if (inline) {
    return (
      <div className="flex flex-col">
        {confirmDialog}
        <section id="history-dock-inline" className="px-5 py-4 border-b border-line">
          <div className="flex items-baseline justify-between mb-1">
            <h3 className="text-[13px] font-semibold">Customer photos</h3>
            <span className="flex items-center gap-1"><span className="text-[12px] text-muted tabular-nums">{inactiveHistory.length}</span><HowItWorks page="dock" compact className="!h-7" /></span>
          </div>
          <p className="text-[12px] text-muted mb-3">On every device of this account, kept 20 minutes after last use.</p>
          {photoGrid('grid-cols-2')}
        </section>
        <section className="px-5 py-4">
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="text-[13px] font-semibold">Outfits tried here</h3>
            <span className="text-[12px] text-muted tabular-nums">{garments.length}</span>
          </div>
          {garmentGrid('grid-cols-2')}
        </section>
      </div>
    );
  }

  const count = inactiveHistory.length + garments.length;
  const stack = inactiveHistory.slice(0, 2);

  return (
    <>
      {/* ---- Dock button (bottom-right): the latest photos and how many there are ---- */}
      <AnimatePresence>
        {hasSomethingToShow && (
          <motion.div
            key="dock-button"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 16 }}
            transition={spring}
            className="fixed bottom-24 right-4 md:bottom-6 md:right-6 z-40"
          >
            {/* Dragging lives on its own layer: the outer one plays the slide-in, which would
                otherwise reset the saved spot. */}
            <motion.div className="touch-none cursor-grab active:cursor-grabbing" {...drag.props}>
            <motion.button
              id="history-dock-button"
              type="button"
              onClick={() => { if (!drag.justDragged()) setIsModalOpen(true); }}
              key={`dock-btn-${landed}`}
              initial={landed && !reduceMotion ? { scale: 1.14 } : false}
              animate={{ scale: 1 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 14 }}
              whileTap={reduceMotion ? undefined : { scale: 0.95 }}
              aria-label={showTabs ? `Photos and outfits (${count})` : `Recent photos (${count})`}
              className="h-12 pl-1.5 pr-4 rounded-full bg-ink text-white shadow-[0_6px_20px_rgba(26,20,16,0.25)] flex items-center gap-2.5"
            >
              <span className="flex -space-x-3">
                {stack.length ? stack.map((img) => (
                  <span key={img.id} className="size-9 rounded-full overflow-hidden ring-2 ring-ink bg-soft"><ThumbWithFallback src={img.previewUrl} alt="" label="" /></span>
                )) : <span className="size-9 rounded-full grid place-items-center bg-white/10"><Shirt className="w-4 h-4" /></span>}
              </span>
              <span className="text-[13.5px] font-medium">{showTabs ? 'Photos' : 'Recent'}</span>
              <span className="min-w-5 h-5 px-1 rounded-full bg-white text-ink text-[11.5px] font-semibold grid place-items-center tabular-nums">{count}</span>
            </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* The shop's own confirmation, above the dock's own modal. Rendered outside the
          AnimatePresence below on purpose -- it must never depend on an exit animation to
          leave the screen. See ConfirmDialog for why that matters. */}
      {confirmDialog}

      {/* ---- The dock: a bottom sheet on phones, a centred panel on larger screens ---- */}
      {/**
        * The pointer-events guard lives HERE, on a plain wrapper, and not on the backdrop
        * inside. AnimatePresence renders an exiting child from the PREVIOUS tree, so a
        * state-driven style on it stays frozen at 'auto' for the whole exit; and the exit
        * needs requestAnimationFrame, which a hidden tab stops firing. This wrapper re-renders
        * normally, so the backdrop stops catching taps the instant the dock closes.
        */}
      <div style={{ pointerEvents: isModalOpen ? 'auto' : 'none' }}>
      <AnimatePresence>
        {isModalOpen && (
          /* key is REQUIRED: without it AnimatePresence never finishes removing this on exit
             and an invisible full-screen backdrop swallows every tap on the page. */
          <motion.div
            key="dock-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            role="dialog" aria-modal="true" aria-label={showTabs ? 'Your photos and outfits' : 'Recent photos'}
            className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-ink/40 md:p-4"
            onClick={() => setIsModalOpen(false)}
          >
            <motion.div
              initial={reduceMotion ? false : { y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
              transition={spring}
              className="bg-white w-full md:max-w-xl rounded-t-2xl md:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="md:hidden mx-auto mt-2 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
              <div className="flex items-center justify-between px-5 pt-3 md:pt-4 pb-2">
                <h3 className="font-serif text-[22px] leading-tight text-ink">{showTabs ? 'Photos & outfits' : 'Recent photos'}</h3>
                <span className="flex-1" />
                <HowItWorks page="dock" compact />
                <button type="button" onClick={() => setIsModalOpen(false)} aria-label="Close" className="size-9 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-paper">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs. Shared docks only -- a shopper's own dock has nothing to put in a second tab. */}
              {showTabs && (
                <div className="flex gap-5 px-5 border-b border-line" role="tablist">
                  {[['photos', `Photos (${inactiveHistory.length})`], ['garments', `Outfits tried (${garments.length})`]].map(([id, label]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                      className={`relative py-2.5 text-[13.5px] font-medium ${tab === id ? 'text-ink' : 'text-muted hover:text-ink'}`}>
                      {label}
                      {tab === id && <motion.span layoutId="dock-tab-line" transition={spring} className="absolute left-0 right-0 -bottom-px h-0.5 bg-ink" />}
                    </button>
                  ))}
                </div>
              )}

              <div className="px-5 py-4 overflow-y-auto">
                <p className="text-[12.5px] text-muted mb-3">
                  {showTabs
                    ? (tab === 'photos'
                        ? 'Tap a photo to try another outfit on it. Photos go 20 minutes after they were last used.'
                        : 'Outfits tried on here, on any device. Tap one to open it.')
                    : 'Tap a photo to use it again. Photos go 20 minutes after they were last used.'}
                </p>
                {showTabs && tab === 'garments' ? garmentGrid('grid-cols-2 sm:grid-cols-3') : photoGrid('grid-cols-2 sm:grid-cols-3')}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </>
  );
}

/**
 * The Recent / Photos bubble can be dragged out of the way (17 Dec 2026): on a phone it sat on
 * top of the background choices. Dragged up or down anywhere, it settles against the nearer
 * side, and the spot is kept for next time. A drag is never taken as a tap.
 */
const BUBBLE_KEY = 'tryon_dock_bubble';
const EDGE = 16;
function useMovableBubble(reduceMotion) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const el = useRef(null);
  const moved = useRef(false);

  // Where the bubble is allowed to go: inside the visible screen, EDGE px from every side.
  const limits = () => {
    const r = el.current?.getBoundingClientRect();
    if (!r) return null;
    const baseLeft = r.left - x.get(), baseTop = r.top - y.get();
    return {
      left: EDGE - baseLeft, right: window.innerWidth - EDGE - r.width - baseLeft,
      top: EDGE + 56 - baseTop, bottom: window.innerHeight - EDGE - r.height - baseTop,
    };
  };
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const place = (side, top, smooth) => {
    const l = limits(); if (!l) return;
    const tx = side === 'left' ? l.left : l.right;
    const ty = clamp(top, l.top, l.bottom);
    if (smooth && !reduceMotion) {
      animate(x, tx, { type: 'spring', stiffness: 420, damping: 34 });
      animate(y, ty, { type: 'spring', stiffness: 420, damping: 34 });
    } else { x.set(tx); y.set(ty); }
  };
  const saved = () => { try { return JSON.parse(localStorage.getItem(BUBBLE_KEY)) || null; } catch { return null; } };

  // The saved spot is applied when the BUBBLE appears, not when the dock does: the bubble only
  // shows once the photo history has loaded, which on a slow phone is well after the page.
  const apply = () => { const s = saved(); if (s) place(s.side, s.y, false); };
  const timer = useRef(null);
  const applyRef = useRef(apply); applyRef.current = apply;
  // One function for the bubble's whole life: an inline one would be re-attached on every render.
  const watch = useRef(null);
  const attach = useRef((node) => {
    el.current = node;
    clearTimeout(timer.current);
    watch.current?.disconnect(); watch.current = null;
    if (!node) return;
    timer.current = setTimeout(() => applyRef.current(), 450); // after the slide-in has settled
    // The pill widens when a second photo joins it. It is anchored on the right, so on the left
    // side it would slide part-way off the screen: it settles against its side again instead.
    if (typeof ResizeObserver === 'function') {
      let last = 0;
      watch.current = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (last && w !== last) applyRef.current(); last = w; });
      watch.current.observe(node);
    }
  }).current;
  useEffect(() => {
    // A turned or resized screen keeps it on screen.
    const onResize = () => applyRef.current();
    window.addEventListener('resize', onResize);
    return () => { clearTimeout(timer.current); watch.current?.disconnect(); window.removeEventListener('resize', onResize); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    justDragged: () => { const m = moved.current; moved.current = false; return m; },
    props: {
      ref: attach,
      style: { x, y },
      drag: true,
      dragMomentum: false,
      dragElastic: 0.12,
      onDragStart: () => { moved.current = true; },
      onDragEnd: () => {
        const r = el.current?.getBoundingClientRect(); if (!r) return;
        const side = r.left + r.width / 2 < window.innerWidth / 2 ? 'left' : 'right';
        place(side, y.get(), true);
        try { localStorage.setItem(BUBBLE_KEY, JSON.stringify({ side, y: y.get() })); } catch { /* private window */ }
        // The click that ends a drag arrives after this; it must not open the dock.
        setTimeout(() => { moved.current = false; }, 250);
      },
    },
  };
}

