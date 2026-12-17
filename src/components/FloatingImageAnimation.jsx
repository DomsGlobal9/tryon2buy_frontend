import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * A removed photo flies from its slot into the dock, so people see where it went.
 *
 * Centre to centre along a slight arc, shrinking to the size of the photo circle on the dock
 * button and rounding into it. Both rects are measured when it starts, so it begins and ends on
 * the real elements on any screen. Targets, in order: the dock button's photo circle, the dock
 * column on the in-store screen, else the spot where the dock button appears (it is created by
 * this very photo, a moment later).
 *
 * Runs on the Web Animations API, i.e. on the compositor: removing a photo also saves it to the
 * dock, and that work blocked the main thread for ~250ms on a phone -- a framer-motion (main
 * thread) flight visibly jumped through it. Transform and opacity here keep moving regardless.
 *
 * When it lands it tells the dock ('tryon:dock-landed') so the button gives a small bump.
 * With reduced motion it does not fly at all.
 */
const DURATION = 720;

function visible(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
  return r;
}

function findTarget() {
  const btn = visible(document.getElementById('history-dock-button'));
  if (btn) { const s = Math.min(36, btn.height - 12); return { x: btn.left + 6, y: btn.top + (btn.height - s) / 2, s }; }
  const col = visible(document.getElementById('history-dock-inline'));
  if (col) return { x: col.left + 20, y: col.top + 56, s: 48 };
  // Where the dock button will appear (it is made by this very photo, a moment later). Its home is
  // bottom-right (bottom-24 right-4 on a phone, bottom-6 right-6 from md), moved to wherever the
  // person dragged it (ImageHistoryDock keeps that in 'tryon_dock_bubble': a side and a y offset).
  // The photo circle sits at the pill's left end.
  const wide = window.innerWidth >= 768;
  const right = wide ? 24 : 16, bottom = wide ? 24 : 96, pill = 143, h = 48, EDGE = 16;
  let x = window.innerWidth - right - pill;
  let y = window.innerHeight - bottom - h;
  try {
    const spot = JSON.parse(localStorage.getItem('tryon_dock_bubble') || 'null');
    if (spot) {
      if (spot.side === 'left') x = EDGE;
      if (typeof spot.y === 'number') y = Math.min(Math.max(y + spot.y, EDGE + 56), window.innerHeight - EDGE - h);
    }
  } catch { /* no saved spot */ }
  return { x: x + 6, y: y + 6, s: 36 };
}

export default function FloatingImageAnimation({ imageUrl, sourceRect, onComplete }) {
  const reduceMotion = useReducedMotion();
  const imgRef = useRef(null);
  const [go, setGo] = useState(false);
  const onCompleteRef = useRef(onComplete);
  const done = useRef(false);
  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  const finish = (landed) => {
    if (done.current) return;
    done.current = true;
    if (landed) window.dispatchEvent(new Event('tryon:dock-landed'));
    onCompleteRef.current?.();
  };

  useLayoutEffect(() => {
    if (reduceMotion || !sourceRect) { finish(false); return undefined; }
    setGo(true);
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!go || !img) return undefined;
    const t = findTarget();
    const sx = sourceRect.left + sourceRect.width / 2;
    const sy = sourceRect.top + sourceRect.height / 2;
    const dx = t.x + t.s / 2 - sx;
    const dy = t.y + t.s / 2 - sy;
    const end = Math.max(0.04, t.s / Math.max(sourceRect.width, sourceRect.height));
    const lift = Math.min(80, Math.hypot(dx, dy) * 0.15);
    const mid = Math.max(end, 0.5);
    const failsafe = setTimeout(() => finish(false), DURATION + 900); // hidden tabs may never finish
    if (typeof img.animate !== 'function') { finish(false); return () => clearTimeout(failsafe); }
    const fly = img.animate([
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1, offset: 0 },
      { transform: `translate(${dx * 0.42}px, ${dy * 0.42 - lift}px) scale(${mid})`, opacity: 1, offset: 0.42 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end})`, opacity: 0.85, offset: 1 },
    ], { duration: DURATION, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
    // Not compositor properties, so kept apart: if the page stalls they lag, the flight does not.
    img.animate([
      { borderRadius: '8px', boxShadow: '0 4px 12px rgba(26,20,16,0.15)' },
      { borderRadius: '24px', boxShadow: '0 24px 48px rgba(26,20,16,0.28)', offset: 0.42 },
      { borderRadius: `${Math.max(sourceRect.width, sourceRect.height)}px`, boxShadow: '0 2px 6px rgba(26,20,16,0.2)' },
    ], { duration: DURATION, easing: 'ease-out', fill: 'forwards' });
    fly.onfinish = () => finish(true);
    return () => { clearTimeout(failsafe); fly.onfinish = null; };
  }, [go]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sourceRect || reduceMotion || !go) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 9999 }} aria-hidden="true">
      <img
        ref={imgRef}
        src={imageUrl}
        alt=""
        style={{
          position: 'absolute',
          left: sourceRect.left,
          top: sourceRect.top,
          width: sourceRect.width,
          height: sourceRect.height,
          objectFit: 'cover',
          borderRadius: 8,
          transformOrigin: '50% 50%',
          willChange: 'transform, opacity',
        }}
      />
    </div>
  );
}
