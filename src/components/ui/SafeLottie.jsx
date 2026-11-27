import React, { useState, useEffect } from 'react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';

/**
 * A Lottie animation that never leaves a blank hole: if the file fails to load
 * (network down, lottie.host slow or blocked) or takes over 6s, a calm spinner shows instead.
 */
export const LOTTIE_GENERATING = 'https://lottie.host/039ef93c-976a-4c61-a46d-63966c76e96e/9HZrOdg0ww.lottie';
export const LOTTIE_FITTING = 'https://lottie.host/1014dfd1-04b7-4311-bee6-0807da37a820/KcoFjrbtZT.lottie';

export default function SafeLottie({ src, size = 160, className = '' }) {
  const [state, setState] = useState('loading'); // loading | ok | failed
  const [player, setPlayer] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'failed' : s)), 6000);
    return () => clearTimeout(t);
  }, [src]);

  useEffect(() => {
    if (!player) return undefined;
    const ok = () => setState('ok');
    const bad = () => setState('failed');
    player.addEventListener('load', ok);
    player.addEventListener('loadError', bad);
    return () => {
      player.removeEventListener('load', ok);
      player.removeEventListener('loadError', bad);
    };
  }, [player]);

  return (
    <div className={`relative ${className}`} style={{ width: size, height: size }}>
      {state !== 'failed' && (
        <DotLottieReact src={src} loop autoplay dotLottieRefCallback={setPlayer}
          style={{ width: '100%', height: '100%', opacity: state === 'ok' ? 1 : 0, transition: 'opacity .3s' }} />
      )}
      {state !== 'ok' && (
        <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="w-10 h-10 rounded-full border-[3px] border-line border-t-ink animate-spin" />
        </div>
      )}
    </div>
  );
}
