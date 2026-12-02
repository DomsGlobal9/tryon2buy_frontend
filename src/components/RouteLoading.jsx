import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

/**
 * What shows while a page's code is still downloading (it used to be a blank cream screen).
 * Our own moment rather than a progress bar (see BrandLoader). framer-motion only (already in the
 * app); nothing heavy, because this screen is on show precisely while the app is downloading.
 */
const LINES = ['Pressing the pleats…', 'Pinning the drape…', 'Matching the border…', 'Setting the pallu…'];

/** Saree colours the dress form tries on, one after another: body, border. */
const DRAPES = [['#7a1f2b', '#d4a24c'], ['#0f5c4d', '#e0b860'], ['#b7791f', '#7a1f2b'], ['#2b3a67', '#d9b36a']];
const FORM = 'M48 18 C42 30 43 44 51 56 C46 66 47 72 51 78 L69 78 C73 72 74 66 69 56 C77 44 78 30 72 18 Z M51 78 L69 78 L88 140 L32 140 Z';

/**
 * The one loading moment for the whole app: a tailor's dress form on its stand, and a saree that
 * drapes itself onto it -- fabric flowing down, the pallu sweeping across the shoulder -- then
 * the next colour, the way a shopper tries outfit after outfit. A tailoring line changes below.
 * `full` fills the screen with the logo (a page still downloading); without it, it sits in the
 * page's content area (content still arriving).
 */
export function BrandLoader({ full = false, lines = LINES }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [c, setC] = useState(0);
  useEffect(() => {
    if (reduce) return undefined;
    const t = setInterval(() => setI(n => (n + 1) % lines.length), 1600);
    const u = setInterval(() => setC(n => (n + 1) % DRAPES.length), 2400);
    return () => { clearInterval(t); clearInterval(u); };
  }, [reduce, lines.length]);
  const [body, border] = DRAPES[c];

  return (
    <div role="status" aria-label="Loading" className={`${full ? 'min-h-[100dvh] bg-paper' : 'min-h-[55vh]'} grid place-items-center px-6 overflow-hidden`}>
      <div className="flex flex-col items-center">
        {full && (
          <motion.img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-11 md:h-14 object-contain mb-4"
            initial={reduce ? false : { opacity: 0, y: 8, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} />
        )}
        <svg viewBox="0 0 120 160" className={full ? 'w-[120px] md:w-[140px] h-auto' : 'w-[100px] md:w-[120px] h-auto'} aria-hidden="true">
          <defs>
            <clipPath id="form"><path d={FORM} /></clipPath>
          </defs>
          {/* stand */}
          <line x1="60" y1="140" x2="60" y2="153" stroke="#1a1410" strokeWidth="2" />
          <line x1="47" y1="154" x2="73" y2="154" stroke="#1a1410" strokeWidth="2" strokeLinecap="round" />
          <rect x="56" y="10" width="8" height="8" rx="2" fill="#1a1410" />
          {/* the saree, draping down inside the form's outline */}
          <g clipPath="url(#form)">
            <rect x="0" y="0" width="120" height="160" fill="#f3ede4" />
            <AnimatePresence>
              <motion.g key={c}
                initial={reduce ? false : { clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }}
                exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 1.1, ease: [0.65, 0, 0.35, 1] }}>
                <rect x="0" y="0" width="120" height="160" fill={body} />
                {/* pleats */}
                {[44, 52, 60, 68, 76].map(x => <line key={x} x1={x} y1="80" x2={x + (x - 60) * 0.35} y2="140" stroke="#000" strokeOpacity=".14" strokeWidth="1.2" />)}
                {/* hem border */}
                <rect x="0" y="133" width="120" height="7" fill={border} />
              </motion.g>
            </AnimatePresence>
            {/* the pallu, sweeping from the shoulder across the body */}
            <motion.path key={`p${c}`} d="M70 16 L80 16 L46 96 L36 92 Z" fill={border} fillOpacity=".92"
              initial={reduce ? false : { pathLength: 0, opacity: 0, x: 14, y: -10 }} animate={{ pathLength: 1, opacity: 1, x: 0, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.7, delay: reduce ? 0 : 0.6, ease: 'easeOut' }} />
          </g>
          {/* the form's outline, drawn on top */}
          <path d={FORM} fill="none" stroke="#1a1410" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        <div className="h-7 mt-3">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={i} className="text-[16px] md:text-[18px] text-ink/70 font-serif italic"
              initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}>{lines[i]}</motion.p>
          </AnimatePresence>
        </div>
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}

export default function RouteLoading() {
  return <BrandLoader full />;
}

/**
 * After the first page is up, fetch the other app pages quietly so moving between them is
 * instant. Waits for an idle moment and skips slow or data-saving connections.
 */
export function warmPages(loaders) {
  if (typeof window === 'undefined') return;
  const c = navigator.connection;
  if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return;
  const run = () => loaders.forEach((load, n) => setTimeout(() => load().catch(() => {}), n * 250));
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2500);
}
