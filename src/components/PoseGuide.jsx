import { useRef, useState } from 'react';
import Dialog from './ui/Dialog';

/**
 * "How to pose" for the shopper's own photo (20 Dec 2026).
 *
 * The pose tip used to sit only inside the empty photo box, so it vanished as soon as a photo was
 * chosen (kept 20 minutes) -- exactly when a shopper might want to retake a better one. This link
 * stays beside "Your photo" in every state. Opt-in only: nothing checks or blocks the photo (the
 * owner's rule: no warnings on uploads).
 *
 * The four "avoid" pictures are the good example cropped, shrunk, darkened and blurred, so the
 * one thing that changed is plain to see.
 */
const IMG = '/assets/pose-guide/';

const STEPS = [
  { title: 'Head to toe', text: 'Feet in the picture, a little space above the head.' },
  { title: 'Stand straight, face the camera', text: 'Hands loosely in front, as in the example.' },
  { title: 'Fitted clothes, good light', text: 'Daylight or a bright room, a plain wall behind you.' },
  { title: 'Ask someone to take it', text: 'From about 2 metres, at chest height.' },
];

const AVOID = [
  { img: 'avoid-cropped.jpg', text: 'Cut off at the knees' },
  { img: 'avoid-far.jpg', text: 'Too far away' },
  { img: 'avoid-dark.jpg', text: 'A dark room' },
  { img: 'avoid-blurry.jpg', text: 'Blurry or moving' },
];

function Tick() {
  return (
    <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 grid place-items-center rounded-full bg-[#e3efe4]">
      <svg width="9" height="9" viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#2f6b3a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

export default function PoseGuideLink({ className = '' }) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState(null);
  const btn = useRef(null);
  const show = () => {
    const r = btn.current?.getBoundingClientRect();
    setOrigin(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    setOpen(true);
  };
  const close = () => { setOpen(false); btn.current?.focus({ preventScroll: true }); };
  return (
    <>
      <button type="button" ref={btn} onClick={show} data-pose-guide-link
        className={`relative tap-target inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline underline-offset-2 ${className}`}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="2.2" /><path d="M12 8v7m0 0-3 6m3-6 3 6M7 11h10" />
        </svg>
        How to pose
      </button>
      <Dialog open={open} onClose={close} origin={origin} title="How to pose" heading="A photo that fits well"
        footer={<button type="button" onClick={close} className="h-11 w-full sm:w-auto sm:px-6 rounded-lg bg-ink text-white text-[14px] font-medium">Got it</button>}>
        <p className="-mt-1 text-[13px]">The closer you stand like this, the truer the try-on looks.</p>
        <div className="mt-4 grid grid-cols-[112px_1fr] sm:grid-cols-[128px_1fr] gap-4 items-start" data-pose-guide-do>
          <div className="relative">
            <img src={IMG + 'pose-good.jpg'} alt="A woman standing straight, full length, facing the camera" width="128" height="171" decoding="async"
              className="w-full aspect-[3/4] rounded-lg object-cover object-top bg-soft" />
            <span className="absolute left-1.5 top-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#2f6b3a]">Like this</span>
          </div>
          <ul className="grid gap-2.5">
            {STEPS.map((s) => (
              <li key={s.title} className="flex gap-2">
                <Tick />
                <span className="text-[12.5px] leading-snug">
                  <span className="block text-[13px] font-semibold text-ink">{s.title}</span>
                  {s.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <h3 className="mt-5 mb-2 text-[13px] font-semibold text-ink">Avoid this</h3>
        <ul className="grid grid-cols-4 gap-2" data-pose-guide-avoid>
          {AVOID.map((a) => (
            <li key={a.img}>
              <img src={IMG + a.img} alt="" width="120" height="120" decoding="async" className="w-full aspect-square rounded-lg object-cover bg-soft ring-1 ring-accent-dark/30" />
              <p className="mt-1 text-[11.5px] leading-tight">{a.text}</p>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
