import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * The app's one dialog: closes on Escape and on a click outside, sits as a bottom sheet on
 * phones and a centred card elsewhere. Dialogs used to ignore Escape, so a click meant for the
 * page landed on the dialog instead.
 */
export default function Dialog({ open, onClose, title, heading, subheader, closeLabel = 'Close', lang, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          // Above the full-size viewer (z-60): a question asked from the viewer must never open behind it.
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-ink/40"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
          role="dialog" aria-modal="true" aria-label={title} lang={lang}
        >
          <motion.div
            className={`bg-white w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} rounded-t-2xl sm:rounded-xl shadow-xl max-h-[88vh] flex flex-col`}
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <h2 className="font-serif text-[22px] leading-tight text-ink">{heading ?? title}</h2>
              <button type="button" onClick={onClose} aria-label={closeLabel} className="shrink-0 size-8 grid place-items-center rounded-md text-muted hover:bg-soft hover:text-ink">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
            </div>
            {subheader}
            <div className="px-5 pb-5 overflow-y-auto text-[14px] text-muted leading-relaxed">{children}</div>
            {footer && <div className="px-5 py-4 border-t border-line flex flex-col sm:flex-row gap-2 sm:justify-end">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
