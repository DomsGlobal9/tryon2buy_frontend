import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

/**
 * The app's one dialog: closes on Escape and on a click outside, sits as a bottom sheet on
 * phones and a centred card elsewhere. Dialogs used to ignore Escape, so a click meant for the
 * page landed on the dialog instead.
 *
 * `origin` ({ x, y }, the centre of the button that opened it; 16 Dec 2026, owner: "add animation for help popups also
 * while opening"): on a laptop the card grows out of that button and shrinks back into it on closing; on a phone the
 * sheet rises from the bottom edge and sinks back. Reduced motion: a plain fade in, gone at once. Without `origin`
 * every other dialog keeps its usual small rise.
 */
const OUT = [0.7, 0, 0.84, 0];
const IN = [0.16, 1, 0.3, 1];
function cardMotion(origin, reduce) {
  if (!origin) return { initial: { y: 24, opacity: 0 }, animate: { y: 0, opacity: 1 }, exit: { y: 24, opacity: 0 }, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } };
  if (reduce) return { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } }, transition: { duration: 0.15 } };
  if (!window.matchMedia('(min-width: 640px)').matches) {
    return { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%', transition: { duration: 0.15, ease: OUT } }, transition: { duration: 0.3, ease: IN } };
  }
  // The card sits in the middle of the screen (flex centre), so its centre is the screen's: no measuring before paint.
  const from = { x: origin.x - window.innerWidth / 2, y: origin.y - window.innerHeight / 2, scale: 0.3, opacity: 0 };
  return {
    initial: from,
    animate: { x: 0, y: 0, scale: 1, opacity: 1 },
    exit: { ...from, transition: { duration: 0.15, ease: OUT } },
    transition: { duration: 0.3, ease: IN, opacity: { duration: 0.18, ease: 'linear' } },
  };
}
export default function Dialog({ open, onClose, title, heading, subheader, closeLabel = 'Close', lang, origin = null, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const reduce = useReducedMotion();
  const card = open ? cardMotion(origin, reduce) : null;
  const scrimExit = origin ? { opacity: 0, transition: { duration: reduce ? 0 : 0.15, ease: 'easeIn' } } : { opacity: 0 };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          // Above the full-size viewer (z-60): a question asked from the viewer must never open behind it.
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-ink/40"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={scrimExit}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose?.(); } }}
          role="dialog" aria-modal="true" aria-label={title} lang={lang}
        >
          <motion.div
            className={`bg-white w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} rounded-t-2xl sm:rounded-xl shadow-xl max-h-[88dvh] flex flex-col`}
            initial={card.initial} animate={card.animate} exit={card.exit} transition={card.transition}
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <h2 className="font-serif text-[22px] leading-tight text-ink">{heading ?? title}</h2>
              <button type="button" onClick={onClose} aria-label={closeLabel} className="shrink-0 size-8 grid place-items-center rounded-md text-muted hover:bg-soft hover:text-ink">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
            </div>
            {subheader}
            <div className="px-5 pb-5 overflow-y-auto overscroll-contain text-[14px] text-muted leading-relaxed">{children}</div>
            {footer && <div className="px-5 py-4 border-t border-line flex flex-col sm:flex-row gap-2 sm:justify-end">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
