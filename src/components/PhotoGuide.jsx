import Dialog from './ui/Dialog';

/**
 * "How to photograph" -- opened only when a shop asks for it (20 Dec 2026).
 *
 * Better garment photos improve a try-on more than anything else, but the owner ruled out
 * warnings on the photos a shop picks: being judged on upload can stop people using the product.
 * So the help is opt-in, from a link beside "Garment photos", and quality is otherwise looked
 * after silently on the server (the result check).
 */
const IMG = '/assets/photo-guide/';

const DO = {
  SAREE: [
    { img: 'saree-flat.jpg', title: 'Lay the whole saree flat', text: 'On a bed, sofa or floor, in daylight. The body, the border and the pallu all in the picture.' },
    { img: 'pallu.jpg', title: 'Add the pallu up close', text: 'Spread the pallu out and photograph it on its own, in the Pallu box.' },
    { img: 'border.jpg', title: 'Add the border up close', text: 'A short length of the border, straight on, in the Border box.' },
  ],
  OTHER: [
    { title: 'The whole outfit, front side up', text: 'Flat on a bed or floor, or on a mannequin, in daylight. Nothing cut off at the edges.' },
    { title: 'One part in each box', text: 'The full outfit in Full, then the top and the bottom on their own.' },
    { title: 'A plain, light background', text: 'A bedsheet or a wall works well. Keep other clothes out of the picture.' },
  ],
};

const AVOID = [
  { img: 'avoid-plastic.jpg', text: 'In its plastic cover' },
  { img: 'avoid-folded.jpg', text: 'Folded or held in hand' },
  { img: 'avoid-worn.jpg', text: 'Already worn by someone' },
  { img: 'avoid-yellow.jpg', text: 'Yellow room light' },
];

const NAMES = { SAREE: 'a saree', LEHENGA: 'a lehenga', LEHANGA: 'a lehenga', ANARKALI: 'an anarkali', KURTI: 'a kurti', KURTHI: 'a kurti', SHARARA: 'a sharara' };

export default function PhotoGuide({ open, onClose, category = 'SAREE', origin = null }) {
  const cat = String(category || 'SAREE').toUpperCase();
  const steps = cat === 'SAREE' ? DO.SAREE : DO.OTHER;
  return (
    <Dialog open={open} onClose={onClose} origin={origin} title="How to photograph"
      heading={`Photographing ${NAMES[cat] || 'the outfit'}`}
      footer={<button type="button" onClick={onClose} className="h-11 w-full sm:w-auto sm:px-6 rounded-lg bg-ink text-white text-[14px] font-medium">Got it</button>}>
      <p className="-mt-1 text-[13px]">Better photos give a closer match. It takes a minute.</p>
      <h3 className="mt-4 mb-2 text-[13px] font-semibold text-ink">Do this</h3>
      <ul className="grid gap-3" data-photo-guide-do>
        {steps.map((s) => (
          <li key={s.title} className={s.img ? 'grid grid-cols-[72px_1fr] gap-3 items-center' : ''}>
            {s.img && <img src={IMG + s.img} alt="" width="72" height="72" loading="lazy" className="size-[72px] rounded-lg object-cover bg-soft" />}
            <div>
              <p className="text-[13.5px] font-medium text-ink">{s.title}</p>
              <p className="text-[12.5px]">{s.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <h3 className="mt-5 mb-2 text-[13px] font-semibold text-ink">Avoid this</h3>
      <ul className="grid grid-cols-4 gap-2" data-photo-guide-avoid>
        {AVOID.map((a) => (
          <li key={a.img}>
            <img src={IMG + a.img} alt="" width="120" height="120" loading="lazy" className="w-full aspect-square rounded-lg object-cover bg-soft ring-1 ring-accent-dark/30" />
            <p className="mt-1 text-[11.5px] leading-tight">{a.text}</p>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
