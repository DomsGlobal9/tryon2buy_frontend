import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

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
export function Lightbox({ open, layoutId, src, alt = 'Full size', onClose, actions }) {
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
          <button type="button" aria-label="Close" onClick={(e) => { e.stopPropagation(); onClose?.(); }}
            className="absolute top-4 right-4 z-10 size-10 grid place-items-center rounded-full text-white/70 hover:text-white hover:bg-white/10">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
          <motion.img layoutId={layoutId} src={src} alt={alt} onClick={(e) => e.stopPropagation()}
            transition={{ type: 'spring', stiffness: 260, damping: 32 }}
            className="relative max-w-full max-h-[78vh] object-contain rounded-lg" />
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
