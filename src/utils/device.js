import { useEffect, useState } from 'react';

// A phone or tablet: a touch screen without a fine pointer. Decides whether the Camera button
// shows -- on a laptop it only opens a webcam picker nobody wants for a garment photo.
const query = '(pointer: coarse) and (hover: none)';

export function isTouchDevice() {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
}

export function useIsTouchDevice() {
  const [touch, setTouch] = useState(isTouchDevice);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const on = () => setTouch(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return touch;
}
