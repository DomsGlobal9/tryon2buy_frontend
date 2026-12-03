import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { checkPhoto, checkGarment, warmUpPeopleCheck } from './photoCheck';

/**
 * The kiosk's camera: a mirror view with a body outline, a 3-2-1, a flash, then the photo to keep or
 * retake. The photo is checked here (too dark, nobody, two people, not head to toe) before it is used.
 *
 * The preview is mirrored, because people expect a mirror. The photo itself is NOT: writing on a
 * kurta must read the right way round in the try-on.
 */
export default function KioskCamera({ onPhoto, onCancel, garment = null }) {
  // garment: null for the shopper photo, or { noun, hint } to photograph a garment held up to the screen
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [phase, setPhase] = useState('starting'); // starting | live | count | checking | review | nocamera
  const [count, setCount] = useState(3);
  const [flash, setFlash] = useState(false);
  const [shot, setShot] = useState(null); // { canvas, url }
  const [problem, setProblem] = useState(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    let live = true;
    if (!garment) warmUpPeopleCheck();
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!live) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => undefined); }
        setPhase('live');
      } catch {
        if (live) setPhase('nocamera');
      }
    })();
    return () => { live = false; streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the camera starts once per screen

  useEffect(() => () => { if (shot?.url) URL.revokeObjectURL(shot.url); }, [shot]);

  const capture = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) { setPhase('nocamera'); return; }
    // The middle of the frame at 3:4, the shape the try-on works in, at the camera's full height.
    const vh = v.videoHeight, vw = v.videoWidth;
    let ch = vh, cw = Math.round(vh * 3 / 4);
    if (cw > vw) { cw = vw; ch = Math.round(vw * 4 / 3); }
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    canvas.getContext('2d').drawImage(v, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, cw, ch);
    setFlash(true); setTimeout(() => setFlash(false), reduce ? 0 : 260);
    setPhase('checking');
    const verdict = garment ? checkGarment(canvas) : await checkPhoto(canvas);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
    setShot({ canvas, url: URL.createObjectURL(blob), blob });
    setProblem(verdict.ok ? null : verdict);
    setPhase('review');
  };

  const start = () => {
    setProblem(null);
    setPhase('count');
    let n = 3;
    setCount(n);
    const tick = setInterval(() => {
      n -= 1;
      if (n <= 0) { clearInterval(tick); capture(); } else setCount(n);
    }, reduce ? 700 : 1000);
  };

  const retake = () => { if (shot?.url) URL.revokeObjectURL(shot.url); setShot(null); setProblem(null); setPhase('live'); };
  const use = () => {
    const file = new File([shot.blob], garment ? 'garment.jpg' : 'kiosk.jpg', { type: 'image/jpeg' });
    streamRef.current?.getTracks().forEach(t => t.stop());
    onPhoto({ file, preview: URL.createObjectURL(shot.blob) });
  };

  if (phase === 'nocamera') {
    return (
      <div className="k-cam k-center">
        <h2 className="k-h2 k-serif">The camera is not available</h2>
        <p className="k-sub k-light">Please ask the staff to check the camera.</p>
        <button type="button" className="k-btn k-quiet-dark" onClick={onCancel}>Back</button>
      </div>
    );
  }

  return (
    <div className="k-cam" data-phase={phase}>
      <video ref={videoRef} className="k-cam-video" playsInline muted aria-label="Camera" />
      {phase !== 'review' && (
        <>
          {garment ? (
            <div className="k-garment-frame" aria-hidden="true"><i /><i /><i /><i /></div>
          ) : (
          <svg className="k-outline" viewBox="0 0 320 640" aria-hidden="true">
            <path d="M160 18c27 0 46 21 46 48s-19 50-46 50-46-23-46-50 19-48 46-48zM92 140c18-10 44-14 68-14s50 4 68 14c22 12 32 34 36 60l20 170c2 14-8 24-20 24s-20-8-22-20l-14-120v400c0 14-10 24-24 24s-24-10-24-24V420h-0v234c0 14-10 24-24 24s-24-10-24-24V254l-14 120c-2 12-10 20-22 20s-22-10-20-24l20-170c4-26 14-48 36-60z" />
          </svg>
          )}
          <div className="k-live"><i />Camera on</div>
        </>
      )}
      <AnimatePresence>
        {phase === 'count' && (
          <motion.div key={count} className="k-count k-serif" initial={reduce ? false : { scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? undefined : { scale: 0.7, opacity: 0 }} transition={{ duration: 0.35 }}>
            {count}
          </motion.div>
        )}
      </AnimatePresence>
      {flash && <div className="k-flash" />}

      {phase === 'review' && shot && (
        <img src={shot.url} alt="Your photo" className="k-cam-shot" />
      )}

      <div className="k-cam-panel">
        {(phase === 'live' || phase === 'starting') && (
          <>
            <h2 className="k-h2 k-serif">{garment ? `Hold your ${garment.noun} open in the frame` : 'Stand inside the outline'}</h2>
            <p className="k-sub k-light">{garment ? garment.hint : 'Head to toe, facing the screen. Arms a little away from your body.'}</p>
            <div className="k-row">
              <button type="button" className="k-btn k-quiet-dark" onClick={onCancel}>Back</button>
              <button type="button" className="k-btn k-primary k-grow" onClick={start} disabled={phase !== 'live'}>I'm ready</button>
            </div>
          </>
        )}
        {phase === 'count' && <p className="k-sub k-light k-tc">Hold still…</p>}
        {phase === 'checking' && <p className="k-sub k-light k-tc">Checking the photo…</p>}
        {phase === 'review' && (
          problem ? (
            <>
              <h2 className="k-h2 k-serif">{problem.title}</h2>
              <p className="k-sub k-light">{problem.line}</p>
              <div className="k-row">
                <button type="button" className="k-btn k-quiet-dark" onClick={onCancel}>Back</button>
                <button type="button" className="k-btn k-primary k-grow" onClick={retake}>Take it again</button>
              </div>
            </>
          ) : (
            <>
              <h2 className="k-h2 k-serif">{garment ? `Is the whole ${garment.noun} clear?` : 'Happy with this one?'}</h2>
              <p className="k-sub k-light">{garment ? 'Colour, border and pattern should all show. Hands in the photo are fine.' : "It's used for every piece you picked."}</p>
              <div className="k-row">
                <button type="button" className="k-btn k-quiet-dark" onClick={retake}>Retake</button>
                <button type="button" className="k-btn k-primary k-grow" onClick={use}>{garment ? 'Use this garment' : 'Use this photo'}</button>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
