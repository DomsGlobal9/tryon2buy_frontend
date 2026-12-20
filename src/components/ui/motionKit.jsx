import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

/** Calm house easing: quick out, long settle. */
const EASE = [0.22, 1, 0.36, 1];

/** A grid tile that rises in, staggered by its place in the list (capped so long lists don't drag). */
export function RiseIn({ index = 0, children, className = '', as = 'article' }) {
  const M = motion[as] || motion.div;
  return (
    <M layout="position" className={className}
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.45, ease: EASE, delay: Math.min(index, 12) * 0.035 }}>
      {children}
    </M>
  );
}

/** Underlined tabs whose underline glides between choices. */
export function Tabs({ items, value, onChange, id = 'tabs' }) {
  return (
    <div className="flex items-center gap-5" role="tablist">
      {items.map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={`relative pb-3 text-[14px] font-medium transition-colors ${value === key ? 'text-ink' : 'text-muted hover:text-ink'}`}>
          {label}
          {value === key && (
            <motion.span layoutId={`${id}-line`} className="absolute left-0 right-0 -bottom-px h-0.5 bg-ink"
              transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * Full-screen viewer that grows out of the thumbnail it was opened from (shared layoutId),
 * closes on Escape or a click on the backdrop, and shrinks back on close.
 */
export function Lightbox({ open, layoutId, src, alt = 'Full size', onClose, actions, zoomable = false }) {
  // Until the picture has arrived its box has no size, so the cross (pinned to the picture's
  // corner) fell to the middle of the screen, on top of the buttons. Hold a picture-sized space
  // until it loads.
  const [loadedSrc, setLoadedSrc] = useState(null);
  const ready = !src || loadedSrc === src;
  useEffect(() => {
    if (!open || !src) return undefined;
    let live = true;
    const probe = new Image();
    probe.onload = probe.onerror = () => { if (live) setLoadedSrc(src); };
    probe.src = src;
    return () => { live = false; };
  }, [open, src]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="lb" role="dialog" aria-modal="true" aria-label={alt}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 p-4 sm:p-10"
          onClick={onClose}>
          <motion.div className="absolute inset-0 bg-ink/90" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
          {/* The cross sits on the picture's own corner, where the eye is looked for, not on the screen's. */}
          <div className={`relative max-w-full ${ready ? '' : 'w-[min(360px,86vw)] h-[min(480px,70vh)] rounded-lg bg-white/[.06]'}`}>
            {!ready && <span className="absolute inset-0 grid place-items-center text-[13px] text-white/70" role="status">Loading the picture</span>}
            {zoomable ? (
              <ZoomImage src={src} alt={alt} layoutId={layoutId} />
            ) : (
            <motion.img layoutId={layoutId} src={src} alt={alt} onClick={(e) => e.stopPropagation()}
              transition={{ type: 'spring', stiffness: 260, damping: 32 }}
              className="relative max-w-full max-h-[78vh] object-contain rounded-lg" />
            )}
            <motion.button type="button" aria-label="Close" onClick={(e) => { e.stopPropagation(); onClose?.(); }}
              onPointerDown={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1, transition: { delay: 0.12 } }} exit={{ opacity: 0 }}
              className="absolute top-2 right-2 z-10 size-10 grid place-items-center rounded-full bg-white/95 text-ink shadow-md hover:bg-white">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </motion.button>
          </div>
          {actions && (
            <motion.div className="relative flex flex-wrap justify-center gap-2" onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.15 } }} exit={{ opacity: 0 }}>
              {actions}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * The try-on result arriving: it sharpens out of a blur while a soft light wipes down it.
 * Plays only once the picture has actually downloaded (a 2K result can take a few seconds);
 * until then the previous picture stays on screen, softened, with a quiet "Loading" line, so
 * the stage is never an empty box.
 */
export function ResultReveal({ src, alt, className = '', dim = false }) {
  const [loaded, setLoaded] = useState(null); // the src that has finished loading
  const [shown, setShown] = useState(null);   // the last src fully on screen
  const ready = loaded === src;
  useEffect(() => { if (ready) { const t = setTimeout(() => setShown(src), 950); return () => clearTimeout(t); } return undefined; }, [ready, src]);
  return (
    <div className="relative w-full h-full overflow-hidden">
      {shown && shown !== src && (
        <img src={shown} alt="" aria-hidden="true" className={`absolute inset-0 ${className} transition-opacity duration-300 ${ready ? 'opacity-0' : 'opacity-60'}`} />
      )}
      <motion.img key={src} src={src} alt={alt} onLoad={() => setLoaded(src)} onError={() => setLoaded(src)}
        initial={{ opacity: 0, filter: 'blur(18px)', scale: 1.04 }}
        animate={ready ? { opacity: dim ? 0.35 : 1, filter: 'blur(0px)', scale: 1 } : { opacity: 0, filter: 'blur(18px)', scale: 1.04 }}
        transition={{ duration: 0.9, ease: EASE }}
        className={`relative ${className}`} />
      {ready && shown !== src && (
        <motion.span key={`${src}-wipe`} aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-1/3 bg-gradient-to-b from-transparent via-white/45 to-transparent"
          initial={{ top: '-35%' }} animate={{ top: '110%' }} transition={{ duration: 1.1, ease: EASE, delay: 0.1 }} />
      )}
      {!ready && (
        <span className="absolute inset-x-0 bottom-4 text-center text-[12.5px] text-ink/70" role="status">Loading the picture</span>
      )}
    </div>
  );
}

/**
 * A picture to look at closely (17 Dec 2026, shopper try-on): tap to zoom to 2.5x at that spot
 * and tap again to come back; pinch with two fingers (1x-4x); drag to look around while zoomed.
 * Pointer events only, so a mouse works the same way (a click zooms, a drag pans).
 */
function ZoomImage({ src, alt, layoutId }) {
  const box = useRef(null);
  const [t, setT] = useState({ s: 1, x: 0, y: 0 });
  const [anim, setAnim] = useState(true);
  const pts = useRef(new Map());
  const g = useRef(null); // the gesture in progress
  useEffect(() => { setT({ s: 1, x: 0, y: 0 }); }, [src]);

  // Keeps the zoomed picture covering its box: no empty edge can be dragged into view.
  const fit = (n) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return n;
    const s = Math.min(Math.max(n.s, 1), 4);
    const mx = (r.width * (s - 1)) / 2, my = (r.height * (s - 1)) / 2;
    return { s, x: Math.min(Math.max(n.x, -mx), mx), y: Math.min(Math.max(n.y, -my), my) };
  };
  const local = (e) => { const r = box.current.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };

  const down = (e) => {
    e.stopPropagation(); box.current.setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.current.values()];
    setAnim(false);
    if (p.length === 2) g.current = { kind: 'pinch', d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), start: t };
    else g.current = { kind: 'pan', x: e.clientX, y: e.clientY, start: t, moved: false, at: local(e) };
  };
  const move = (e) => {
    if (!pts.current.has(e.pointerId) || !g.current) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.current.values()];
    if (g.current.kind === 'pinch' && p.length === 2) {
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const s0 = g.current.start;
      setT(fit({ ...s0, s: s0.s * (d / g.current.d) }));
    } else if (g.current.kind === 'pan') {
      const dx = e.clientX - g.current.x, dy = e.clientY - g.current.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) g.current.moved = true;
      if (g.current.start.s > 1) setT(fit({ ...g.current.start, x: g.current.start.x + dx, y: g.current.start.y + dy }));
    }
  };
  const up = (e) => {
    e.stopPropagation();
    const was = g.current; pts.current.delete(e.pointerId);
    if (pts.current.size === 0) g.current = null;
    else if (pts.current.size === 1 && was?.kind === 'pinch') { const [q] = pts.current.values(); g.current = { kind: 'pan', x: q.x, y: q.y, start: t, moved: true }; }
    setAnim(true);
    // A tap: zoom in at that spot, or back out.
    if (was?.kind === 'pan' && !was.moved) {
      setT(t.s > 1 ? { s: 1, x: 0, y: 0 } : fit({ s: 2.5, x: -was.at.x * 1.5, y: -was.at.y * 1.5 }));
    }
  };

  return (
    <motion.div ref={box} onClick={(e) => e.stopPropagation()} layoutId={layoutId}
      transition={{ type: 'spring', stiffness: 260, damping: 32 }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      className="relative max-w-full max-h-[78vh] overflow-hidden rounded-lg touch-none select-none"
      style={{ cursor: t.s > 1 ? 'grab' : 'zoom-in' }}>
      <img src={src} alt={alt} draggable={false} data-zoom={t.s.toFixed(2)}
        className="block max-w-full max-h-[78vh] object-contain"
        style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`, transition: anim ? 'transform 220ms cubic-bezier(.16,1,.3,1)' : 'none' }} />
      {t.s === 1 && <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ink/70 px-3 py-1 text-[12px] text-white">Tap or pinch to zoom</span>}
    </motion.div>
  );
}

/**
 * A sheet that comes up from the bottom of a phone screen (17 Dec 2026, shopper "Change the
 * look"). Closes on a tap outside, a swipe down, the cross or Escape; focus moves into it when it
 * opens. Reduced motion: it fades instead of sliding.
 */
export function BottomSheet({ open, onClose, children, label = 'Change the look', hideFrom = 'md:hidden' }) {
  const reduce = useReducedMotion();
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => panel.current?.focus({ preventScroll: true }), 50);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div key="sheet" className={`fixed inset-0 z-50 ${hideFrom}`} role="dialog" aria-modal="true" aria-labelledby="look-sheet-title" aria-label={label}>
          <motion.div className="absolute inset-0 bg-ink/40" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0.12 : 0.22 }} />
          <motion.div ref={panel} tabIndex={-1} data-look-sheet
            className="absolute inset-x-0 bottom-0 bg-white rounded-t-2xl shadow-[0_-8px_30px_rgba(26,20,16,0.18)] pb-[env(safe-area-inset-bottom)] outline-none max-h-[85dvh] overflow-y-auto"
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={reduce ? { duration: 0.12 } : { type: 'tween', duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            drag={reduce ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} dragSnapToOrigin
            onDragEnd={(_, info) => { if (info.offset.y > 90 || info.velocity.y > 600) onClose?.(); }}>
            <div className="flex items-center justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing touch-none">
              <span className="h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
            </div>
            <button type="button" aria-label="Close" onClick={onClose}
              className="absolute top-2 right-2 size-9 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-soft">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

