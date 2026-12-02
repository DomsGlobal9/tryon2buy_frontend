import React from 'react';
import { categoryLabel } from '../../utils/categories';

/**
 * Outfit-type filter used by the Gallery, the shop page and the B2B catalog. A single row on
 * wider screens; on phones an aligned three-column grid, because a sideways-scrolling row hid
 * the last types off the edge of the screen.
 */
export default function TypeFilter({ types, value, onChange, className = '' }) {
  const all = ['ALL', ...types];
  return (
    <div className={`grid grid-cols-3 sm:flex sm:w-fit rounded-lg border border-line bg-white overflow-hidden ${className}`} role="group" aria-label="Outfit type">
      {all.map((t, i) => (
        <button key={t} type="button" onClick={() => onChange(t)} aria-pressed={value === t}
          className={`h-9 px-3.5 text-[13px] whitespace-nowrap transition-colors border-line
            ${i % 3 ? 'border-l' : ''} ${i >= 3 ? 'border-t' : ''} sm:border-t-0 ${i ? 'sm:border-l' : 'sm:border-l-0'}
            ${value === t ? 'bg-ink text-white' : 'text-muted hover:text-ink hover:bg-paper'}`}>
          {t === 'ALL' ? 'All' : categoryLabel(t)}
        </button>
      ))}
    </div>
  );
}
