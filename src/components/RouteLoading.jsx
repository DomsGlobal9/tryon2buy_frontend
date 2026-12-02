import React, { useEffect, useState } from 'react';

/**
 * What shows while a page's code is still downloading (it used to be a blank cream screen).
 * Our own moment rather than a progress bar: the logo, and under it a needle running a line of
 * stitches across, with a tailoring word that changes while you wait.
 */
const LINES = ['Pressing the pleats…', 'Pinning the drape…', 'Matching the border…', 'Setting the pallu…'];

export default function RouteLoading() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI(n => (n + 1) % LINES.length), 1400);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" aria-label="Loading" className="min-h-[100dvh] bg-paper grid place-items-center px-6">
      <div className="flex flex-col items-center">
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-9 md:h-11 object-contain stitch-logo" />
        <svg className="stitch mt-5" width="220" height="28" viewBox="0 0 220 28" aria-hidden="true">
          {/* the cloth edge */}
          <line x1="6" y1="20" x2="214" y2="20" stroke="#e6ddd1" strokeWidth="1" />
          {/* the running stitch being sewn */}
          <line className="stitch-run" x1="10" y1="14" x2="210" y2="14" stroke="#c2410c" strokeWidth="3" strokeLinecap="round" strokeDasharray="10 8" />
          {/* the needle and its thread */}
          <g className="stitch-needle">
            <path d="M0 14 L22 12.5 L22 15.5 Z" fill="#1a1410" />
            <ellipse cx="18" cy="14" rx="2.2" ry="0.9" fill="#faf7f2" />
          </g>
        </svg>
        <p key={i} className="stitch-word mt-3 text-[15px] text-ink/70 font-serif italic">{LINES[i]}</p>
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
