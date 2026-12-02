import React, { useState } from 'react';
import { CircleHelp, Check } from 'lucide-react';
import Dialog from './Dialog';
import HELP from '../../help/howItWorks';

/**
 * The "How it works" link and its panel (a sheet from the bottom on phones). `page` is a key in
 * help/howItWorks.js. `compact` shows only the icon, for tight headers on phones.
 */
export default function HowItWorks({ page, compact = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const h = HELP[page];
  if (!h) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`How it works: ${h.title}`}
        className={`h-9 px-2 md:px-3 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink hover:bg-soft transition-colors whitespace-nowrap ${className}`}>
        <CircleHelp className="w-4 h-4" />
        {!compact && <span className="hidden sm:inline">How it works</span>}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={h.title}>
        <p className="text-[14px] text-muted">{h.summary}</p>
        <ol className="mt-4 space-y-3">
          {h.steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="size-6 shrink-0 grid place-items-center rounded-full bg-ink text-white text-[12px] font-semibold">{i + 1}</span>
              <p className="text-[14px] leading-snug pt-0.5"><span className="font-semibold">{s.b}</span> {s.t}</p>
            </li>
          ))}
        </ol>
        {h.good?.length > 0 && (
          <div className="mt-5 rounded-lg bg-paper p-4">
            <p className="text-[12px] uppercase tracking-[0.12em] text-muted">Good to know</p>
            <ul className="mt-2 space-y-1.5">
              {h.good.map((g, i) => (
                <li key={i} className="flex gap-2 text-[13.5px] leading-snug"><Check className="w-4 h-4 mt-0.5 shrink-0 text-accent" />{g}</li>
              ))}
            </ul>
          </div>
        )}
        <button type="button" onClick={() => setOpen(false)} className="mt-5 h-11 w-full rounded-lg bg-ink text-white text-[14px] font-medium">Got it</button>
      </Dialog>
    </>
  );
}
