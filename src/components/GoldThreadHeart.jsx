import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * The try-on result's heart, "gold thread" (Dec 2026, the owner's choice):
 *   like   — a gold zari thread draws the heart's outline (~520 ms), the heart fills crimson with a
 *            small pop (~320 ms), then five gold sparkles rise from inside it and fade (~700 ms);
 *            a tiny vibration on phones.
 *   unlike — no thread: it empties with a quiet shrink (~220 ms).
 *   Reduced motion: just fill / empty.
 * Every tap restarts the animation from the current state (the animated parts are keyed by the tap),
 * so rapid like-unlike-like never leaves a half-drawn thread or stray sparkles.
 * The path is lucide's Heart, so it is the same shape the page always showed.
 */
const PATH = 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5';
const GOLD = '#d9a441', CRIMSON = '#d6334a', INK = '#1a1410';
const SPARKS = [[-7, 0], [-3.5, -3], [0, 1], [3.5, -3], [7, 0]]; // x offset, start-y nudge (px)

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export default function GoldThreadHeart({ liked, onToggle, className = '' }) {
  const [tap, setTap] = useState(null);           // { id, kind: 'like' | 'unlike' } — the animation to play
  const [length, setLength] = useState(70);
  const measure = useRef(null);
  useLayoutEffect(() => { try { setLength(Math.ceil(measure.current.getTotalLength())); } catch { /* keep the estimate */ } }, []);
  // the sparkles are gone after their run, so nothing is left over even if the page stays open
  useEffect(() => { if (!tap) return undefined; const t = setTimeout(() => setTap(null), 1500); return () => clearTimeout(t); }, [tap]);

  const press = () => {
    const kind = liked ? 'unlike' : 'like';
    if (!reducedMotion()) setTap({ id: Date.now() + Math.random(), kind });
    if (kind === 'like') { try { navigator.vibrate?.(12); } catch { /* not on this device */ } }
    onToggle();
  };

  const playing = tap && !reducedMotion();
  const liking = playing && tap.kind === 'like';
  return (
    <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={press} aria-pressed={liked} aria-label={liked ? 'Liked' : 'Like this one'}
      className={`gt-heart ${className}`}>
      <svg key={playing ? tap.id : 'still'} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"
        className={liking ? 'gt-pop' : playing ? 'gt-shrink' : ''} style={{ overflow: 'visible' }}>
        <path ref={measure} d={PATH} fill={liked ? CRIMSON : 'none'} stroke={liked ? CRIMSON : INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className={liking ? 'gt-fill' : ''} />
        {liking && (
          <path d={PATH} fill="none" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
            className="gt-thread" style={{ strokeDasharray: length, strokeDashoffset: length, '--gt-len': length }} />
        )}
      </svg>
      {liking && (
        <span key={`s${tap.id}`} className="gt-sparks" aria-hidden="true">
          {SPARKS.map(([x, y], i) => (
            <i key={i} style={{ left: `calc(50% + ${x}px - 2.5px)`, top: `calc(50% + ${y}px - 2.5px)`, animationDelay: `${600 + i * 70}ms` }} />
          ))}
        </span>
      )}
    </button>
  );
}
