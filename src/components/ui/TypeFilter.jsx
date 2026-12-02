import React, { useId } from 'react';
import { motion } from 'framer-motion';
import { categoryLabel } from '../../utils/categories';

/**
 * Outfit-type filter used by the Gallery, the shop page and the B2B catalog. A single row on
 * wider screens; on phones an aligned three-column grid, because a sideways-scrolling row hid
 * the last types off the edge of the screen. The ink fill slides to the chosen type.
 */
export default function TypeFilter({ types, value, onChange, className = '' }) {
  const all = ['ALL', ...types];
  const pill = useId();
  return (
    <div className={`grid grid-cols-3 sm:flex sm:w-fit rounded-lg border border-line bg-white overflow-hidden ${className}`} role="group" aria-label="Outfit type">
      {all.map((t, i) => (
        <button key={t} type="button" onClick={() => onChange(t)} aria-pressed={value === t}
          className={`relative h-9 px-3.5 text-[13px] whitespace-nowrap transition-colors border-line
            ${i % 3 ? 'border-l' : ''} ${i >= 3 ? 'border-t' : ''} sm:border-t-0 ${i ? 'sm:border-l' : 'sm:border-l-0'}
            ${value === t ? 'text-white' : 'text-muted hover:text-ink hover:bg-paper'}`}>
          {value === t && (
            <motion.span layoutId={pill} className="absolute inset-0 bg-ink"
              transition={{ type: 'spring', stiffness: 520, damping: 40 }} />
          )}
          <span className="relative">{t === 'ALL' ? 'All' : categoryLabel(t)}</span>
        </button>
      ))}
    </div>
  );
}
