import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import Dialog from './ui/Dialog';

// Real samples provided by user
const realSampleSaree1 = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/garments/_DSC0149.jpg";
const realSampleSaree2 = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/garments/91be8c6a-9213-4627-b78d-088db18a08f3.jpg";
const realSampleBlouse1 = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/garments/blouse1.JPG";
const realSampleBlouse2 = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/garments/blouse2.JPG";

// Anarkali Samples
const anarkaliFull1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1784805925/content_3_oudsco.jpg";
const anarkaliTop1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1784805925/content_5_ljagq5.jpg";
const anarkaliBottom1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1784805925/content_4_neb0xd.jpg";

const anarkaliFull2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1784806111/content_xaru3w.jpg";
const anarkaliTop2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1784806100/content_1_faort2.jpg";
const anarkaliBottom2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1784806110/content_7_c3zqmk.jpg";

// Lehenga Samples
const lehangaFull1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320656/debb32ea-b3f7-45a3-ac54-bdd9994a4cc1_nvldkp.png";
const lehangaTop1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320702/c3e089f3-070d-4d78-a34d-f0de46218ec9_drdbdl.png";
const lehangaBottom1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320694/c782961e-3680-4040-a45a-64ea894d74aa_nmppvx.png";

const lehangaFull2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320827/a6d2f9bd-311f-48a0-a5f1-dcd17810f051_jfgvhk.png";
const lehangaTop2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320841/b2e11fea-e1a6-443b-b5d3-927fecb3d7a9_lamxsr.png";
const lehangaBottom2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320829/acb9c58c-dafc-4a2d-8256-e601916ca0ae_bg86yu.png";

// Kurthi Samples
const kurthiFull1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320942/e7f57e95-ebda-44d0-89fe-b707d44cc03b_ddvj8t.png";
const kurthiTop1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320961/1ce21892-55e1-4eb0-8722-16d0a103d83e_rgyedx.png";
const kurthiBottom1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785320951/b0990a70-4d69-4bb6-ac51-c88ed9f5dab3_yzzq1f.png";

const kurthiFull2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785321138/1d12a54e-ee96-4fff-9665-b61b964efff6_pgumoy.png";
const kurthiTop2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785321165/ce64fd21-a18f-488a-a1ec-00c6e1e4302f_fsznty.png";
const kurthiBottom2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785321148/92b1b0db-647a-406c-a105-bb02845e1a48_gokm1t.png";

// Sharara Samples
const shararaFull1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785411910/e0687f57-d87a-41ac-a419-e41f898dd693_xpjjrt.png";
const shararaTop1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785411923/58c545d2-641f-4b8e-8103-bcd2503ac445_zuoopf.png";
const shararaBottom1 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785411917/440841db-9cda-482f-a787-89775b245cd9_vm86hm.png";

const shararaFull2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785411930/13518b41-1197-49b3-9410-b76da5d129c0_eocv0e.png";
const shararaTop2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785412086/44346846-408e-4e72-a390-7b6adb550a78_nwjbsq.png";
const shararaBottom2 = "https://res.cloudinary.com/doiezptnn/image/upload/v1785411950/29ab400e-a62f-4b76-b23d-bfb055850b6c_jucwky.png";


/** Ready-made sets per outfit type. A set fills every photo box at once. */
const SETS = {
  ANARKALI: [
    { name: 'Pink Anarkali Suit', full: anarkaliFull1, top: anarkaliTop1, bottom: anarkaliBottom1 },
    { name: 'Green Anarkali Suit', full: anarkaliFull2, top: anarkaliTop2, bottom: anarkaliBottom2 },
  ],
  LEHANGA: [
    { name: 'Pink Lehenga Set', full: lehangaFull1, top: lehangaTop1, bottom: lehangaBottom1 },
    { name: 'Blue Lehenga Set', full: lehangaFull2, top: lehangaTop2, bottom: lehangaBottom2 },
  ],
  KURTHI: [
    { name: 'Navy Blue Kurta Set', full: kurthiFull1, top: kurthiTop1, bottom: kurthiBottom1 },
    { name: 'Olive Green Kurta Set', full: kurthiFull2, top: kurthiTop2, bottom: kurthiBottom2 },
  ],
  SHARARA: [
    { name: 'Peach Sharara Suit', full: shararaFull1, top: shararaTop1, bottom: shararaBottom1 },
    { name: 'Maroon & Taupe Embroidered Sharara', full: shararaFull2, top: shararaTop2, bottom: shararaBottom2 },
  ],
};
const SAREES = [realSampleSaree1, realSampleSaree2];
const BLOUSES = [realSampleBlouse1, realSampleBlouse2];

/** One picture you can pick. Shimmers until it has loaded; a dark ring and a tick when chosen. */
function Pick({ src, on, label, onPick, small = false }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onPick} aria-pressed={on} aria-label={label}
      className={`relative block w-full aspect-[3/4] rounded-lg overflow-hidden shimmer ring-2 ring-offset-2 transition ${on ? 'ring-ink' : 'ring-transparent hover:ring-line'}`}>
      <img src={src} alt="" decoding="async" className="w-full h-full object-cover" />
      {small && label && <span className="absolute left-1.5 bottom-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[11px] text-ink">{label}</span>}
      {on && <span className="absolute top-1.5 right-1.5 size-6 grid place-items-center rounded-full bg-ink text-white"><Check className="w-3.5 h-3.5" /></span>}
    </motion.button>
  );
}

export default function SampleWorkspaceModal({ isOpen, onClose, category, garmentUploads, setGarmentUploads }) {
  const sets = SETS[category];
  const done = category === 'SAREE' ? !!garmentUploads.saree : !!garmentUploads.full;
  return (
    <Dialog open={isOpen} onClose={onClose} title="Sample photos" wide>
      <p className="text-[13.5px] text-muted">
        {category === 'SAREE' ? 'Pick a saree, and a blouse if you like. They go straight into your photo boxes.' : 'Pick a set. All its photos go straight into your photo boxes.'}
      </p>

      {category === 'SAREE' && (
        <div className="mt-4 grid sm:grid-cols-2 gap-6">
          {[['Saree', 'saree', SAREES], ['Blouse', 'blouse', BLOUSES]].map(([title, slot, list]) => (
            <section key={slot}>
              <h3 className="text-[13px] font-semibold mb-2.5 flex items-center gap-1.5">
                {title}{slot === 'blouse' && <span className="font-normal text-muted">· optional</span>}
                {garmentUploads[slot] && <Check className="w-3.5 h-3.5 text-accent" />}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {list.map((url, i) => (
                  <Pick key={url} src={url} label={`${title} ${i + 1}`} on={garmentUploads[slot]?.url === url}
                    onPick={() => setGarmentUploads(prev => ({ ...prev, [slot]: { url, file: null } }))} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {sets && (
        <div className="mt-4 space-y-5">
          {sets.map((s) => {
            const on = garmentUploads.full?.url === s.full;
            const pick = () => setGarmentUploads({ full: { url: s.full, file: null }, top: { url: s.top, file: null }, bottom: { url: s.bottom, file: null } });
            return (
              <section key={s.name}>
                <h3 className="text-[13px] font-semibold mb-2.5 flex items-center gap-1.5">{s.name}{on && <Check className="w-3.5 h-3.5 text-accent" />}</h3>
                <div className="grid grid-cols-3 gap-3">
                  {[['Full', s.full], ['Top', s.top], ['Bottom', s.bottom]].map(([label, url]) => (
                    <Pick key={label} src={url} label={label} small on={on} onPick={pick} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {category !== 'SAREE' && !sets && (
        <p className="mt-4 rounded-lg bg-paper p-6 text-center text-[13.5px] text-muted">No sample photos for this outfit type yet.</p>
      )}

      <button type="button" onClick={onClose} disabled={!done}
        className="mt-6 h-11 w-full rounded-lg bg-ink text-white text-[14px] font-medium disabled:bg-[#d9cfc2]">
        {done ? 'Use these photos' : 'Pick a sample above'}
      </button>
    </Dialog>
  );
}
