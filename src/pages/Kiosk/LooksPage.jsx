import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { readLooks } from './looksLink';

/**
 * What a shopper's phone opens from the kiosk's QR code: the try-ons they made, to keep.
 * The list rides in the address after the #, so this page asks no server for anything.
 */
export default function LooksPage() {
  // A second code scanned into the same tab changes only the #, so the page listens for it.
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const data = useMemo(() => readLooks(hash), [hash]);
  const looks = data?.looks ?? [];
  return (
    <div className="min-h-screen bg-paper text-ink font-sans">
      <header className="h-14 border-b border-line bg-white flex items-center justify-center">
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-7 object-contain" />
      </header>
      <main className="max-w-[560px] mx-auto px-4 py-6">
        <p className="text-[12px] uppercase tracking-[1.5px] text-muted">{data?.shop ? `From ${data.shop}` : 'Your try-ons'}</p>
        <h1 className="font-serif text-[32px] leading-tight mt-1">{looks.length ? 'Your looks to keep' : 'Nothing to show'}</h1>
        {!looks.length && <p className="text-[14px] text-muted mt-2">This link is missing its pictures. Scan the code on the screen again.</p>}
        <ul className="mt-5 flex flex-col gap-6">
          {looks.map((l, i) => (
            <li key={i}>
              <img src={l.url} alt={l.title} className="w-full aspect-[3/4] object-cover rounded-lg bg-soft" />
              <div className="flex items-start justify-between gap-3 mt-2">
                <div>
                  <div className="font-serif text-[20px] leading-tight">{l.title}</div>
                  {l.colourName && <div className="text-[13px] text-muted">{l.colourName}</div>}
                </div>
                <a href={l.url} download target="_blank" rel="noreferrer" className="h-11 px-4 rounded-lg border border-line text-[13px] font-medium flex items-center gap-1.5 shrink-0">
                  <Download className="w-4 h-4" /> Save
                </a>
              </div>
            </li>
          ))}
        </ul>
        {looks.length > 0 && <p className="text-[11px] text-muted mt-6 leading-relaxed">Pictures made by a computer to give you an idea. The real piece may sit differently.</p>}
      </main>
    </div>
  );
}
