import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

/**
 * What shows while a page's code is still downloading (it used to be a blank cream screen).
 * Our own moment rather than a progress bar: a swatch of silk ripples, a needle runs a line of
 * stitches across it, and a tailoring word changes underneath. framer-motion only (already in the
 * app); nothing heavy, because this screen is on show precisely while the app is downloading.
 */
const LINES = ['Pressing the pleats…', 'Pinning the drape…', 'Matching the border…', 'Setting the pallu…'];
const STITCH = 'M10 34 Q 35 26 60 34 T 110 34 T 160 34 T 210 34';

export default function RouteLoading() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return undefined;
    const t = setInterval(() => setI(n => (n + 1) % LINES.length), 1500);
    return () => clearInterval(t);
  }, [reduce]);
  const loop = (d) => (reduce ? { duration: 0 } : { duration: d, repeat: Infinity, ease: 'easeInOut' });

  return (
    <div role="status" aria-label="Loading" className="min-h-[100dvh] bg-paper grid place-items-center px-6 overflow-hidden">
      <div className="flex flex-col items-center">
        <motion.img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-9 md:h-11 object-contain"
          initial={reduce ? false : { opacity: 0, y: 8, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} />

        <svg className="mt-1" width="240" height="56" viewBox="0 6 220 50" aria-hidden="true">
          <defs>
            <linearGradient id="silk" x1="0" x2="1">
              <stop offset="0" stopColor="#f3e3d3" />
              <stop offset=".5" stopColor="#ecd2bb" />
              <stop offset="1" stopColor="#f3e3d3" />
            </linearGradient>
          </defs>
          {/* a swatch of silk, gently rippling */}
          <motion.path fill="url(#silk)"
            animate={reduce ? undefined : { d: [
              'M0 22 Q 55 12 110 22 T 220 22 L 220 46 Q 165 56 110 46 T 0 46 Z',
              'M0 24 Q 55 32 110 22 T 220 20 L 220 48 Q 165 40 110 48 T 0 44 Z',
              'M0 22 Q 55 12 110 22 T 220 22 L 220 46 Q 165 56 110 46 T 0 46 Z'] }}
            d="M0 22 Q 55 12 110 22 T 220 22 L 220 46 Q 165 56 110 46 T 0 46 Z"
            transition={loop(3)} />
          {/* the running stitch, sewn left to right */}
          <motion.path d={STITCH} fill="none" stroke="#c2410c" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="9 7"
            initial={{ pathLength: reduce ? 1 : 0 }} animate={reduce ? undefined : { pathLength: [0, 1, 1], opacity: [1, 1, 0] }}
            transition={reduce ? undefined : { duration: 2.2, times: [0, 0.8, 1], repeat: Infinity, ease: 'linear' }} />
          {/* the needle, riding the same line */}
          {!reduce && (
            <motion.g style={{ offsetPath: `path('${STITCH}')`, offsetRotate: 'auto' }}
              initial={{ offsetDistance: '0%' }} animate={{ offsetDistance: ['0%', '100%', '100%'], opacity: [1, 1, 0] }}
              transition={{ duration: 2.2, times: [0, 0.8, 1], repeat: Infinity, ease: 'linear' }}>
              <path d="M-4 0 L16 -1.6 L16 1.6 Z" fill="#1a1410" transform="translate(-16 0)" />
              <ellipse cx="-2" cy="0" rx="2.2" ry="0.8" fill="#faf7f2" transform="translate(-16 0)" />
            </motion.g>
          )}
        </svg>

        <div className="h-6 -mt-1">
          <AnimatePresence mode="wait">
            <motion.p key={i} className="text-[15px] text-ink/70 font-serif italic"
              initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}>{LINES[i]}</motion.p>
          </AnimatePresence>
        </div>
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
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
