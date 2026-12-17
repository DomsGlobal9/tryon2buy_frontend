import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp, Check } from 'lucide-react';
import Dialog from './Dialog';
import HELP from '../../help/howItWorks';
import { POPUP_LANGS, useHelpLang, chrome, popupsIn, wholeOrEnglish } from '../../help/popupLang';

/**
 * The "How it works" link and its panel (a sheet from the bottom on phones). `page` is a key in
 * help/howItWorks.js. `compact` shows only the icon, for tight headers on phones.
 *
 * In five languages (16 Dec 2026, owner: "all how it works also should be in all langs", same pass as Inventory):
 * the panel opens in the language saved in `scaleezy_help_lang`, with a row of languages under the title. Changing it
 * glides one bead to the new language and the words write themselves in. Opening: the box grows out of the button
 * (a sheet rises on phones) and the words write in once it has landed; closing plays it backwards.
 */
export default function HowItWorks({ page, compact = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const [origin, setOrigin] = useState(null);
  const [lang, setLang] = useHelpLang();
  const [tr, setTr] = useState(null);
  const en = HELP[page];

  useEffect(() => {
    let alive = true;
    if (!open || lang === 'en') { setTr(null); return undefined; }
    popupsIn(lang).then((all) => { if (alive) setTr(all?.[page] ? { lang, words: all[page] } : null); });
    return () => { alive = false; };
  }, [open, lang, page]);

  const ink = useInk(lang, open);
  if (!en) return null;
  // English until the chosen language has loaded, and whenever its text is not whole.
  const h = tr?.lang === lang ? wholeOrEnglish(en, tr.words) : en;
  const show = () => {
    const r = btn.current?.getBoundingClientRect();
    setOrigin(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    setOpen(true);
  };
  // Escape, a tap outside, the cross and Got it all come here; the dialog plays its way out, focus goes back home.
  const close = () => { setOpen(false); btn.current?.focus({ preventScroll: true }); };

  return (
    <>
      <button ref={btn} type="button" onClick={show} aria-label={`How it works: ${en.title}`} data-how-it-works={page}
        className={`relative tap-target h-9 px-2 md:px-3 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink hover:bg-soft transition-colors whitespace-nowrap ${className}`}>
        <CircleHelp className="w-4 h-4" />
        {!compact && <span className="hidden sm:inline">How it works</span>}
      </button>
      <Dialog open={open} onClose={close} origin={origin} title={h.title} lang={lang} closeLabel={chrome(lang, 'close')}
        heading={<span key={ink.key} className={`block ${ink.className}`}><span className="block">{h.title}</span></span>}
        subheader={<PopupLangs lang={lang} setLang={setLang} />}>
        <div key={ink.key} className={ink.className} data-how-it-works-dialog={page}>
          <p className="text-[14px] text-muted">{h.summary}</p>
          <p className="mt-4 text-[12px] font-semibold text-muted">{chrome(lang, 'steps')}</p>
          <ol className="mt-2 space-y-3">
            {h.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="size-6 shrink-0 grid place-items-center rounded-full bg-ink text-white text-[12px] font-semibold">{i + 1}</span>
                <p className="text-[14px] leading-snug pt-0.5 text-ink"><span className="font-semibold">{s.b}</span>{s.t ? ` ${s.t}` : ''}</p>
              </li>
            ))}
          </ol>
          {h.good?.length > 0 && (
            <div className="mt-5 rounded-lg bg-paper p-4">
              <p className="text-[12px] font-semibold text-muted">{chrome(lang, 'good')}</p>
              <ul className="mt-2 space-y-1.5">
                {h.good.map((g, i) => (
                  <li key={i} className="flex gap-2 text-[13.5px] leading-snug text-ink"><Check className="w-4 h-4 mt-0.5 shrink-0 text-accent" />{g}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <button type="button" onClick={close} className="mt-5 h-11 w-full rounded-lg bg-ink text-white text-[14px] font-medium">{chrome(lang, 'ok')}</button>
      </Dialog>
    </>
  );
}

/**
 * The words "write themselves in": on opening (after the box has landed, .hiw-ink-open adds 140ms) and again after a
 * language change. A new key per language makes React draw the text afresh, which starts the CSS reveal (.hiw-ink).
 */
function useInk(lang, open) {
  const base = useRef(lang);
  const changed = useRef(false);
  const wasOpen = useRef(open);
  if (open && !wasOpen.current) { base.current = lang; changed.current = false; }
  wasOpen.current = open;
  if (open && lang !== base.current) changed.current = true;
  return changed.current ? { key: `ink-${lang}`, className: 'hiw-ink' } : { key: 'ink-open', className: 'hiw-ink hiw-ink-open' };
}

/** The row of languages. One bead marks the chosen one and glides to a new choice; it sits still on opening. */
function PopupLangs({ lang, setLang }) {
  const row = useRef(null);
  const [bead, setBead] = useState(null);
  const moved = useRef(false);
  useLayoutEffect(() => {
    const btn = row.current?.querySelector(`[data-lang="${lang}"]`);
    if (!btn) return;
    setBead({ x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight });
    if (moved.current) btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [lang]);
  const pick = (code) => { if (code !== lang) { moved.current = true; setLang(code); } };
  return (
    <div ref={row} className="hiw-langs" role="radiogroup" aria-label={chrome(lang, 'language')} data-hiw-langs>
      {bead && (
        <span aria-hidden="true" className={`hiw-bead${moved.current ? ' glide' : ''}`}
          style={{ width: bead.w, height: bead.h, transform: `translate(${bead.x}px, ${bead.y}px)` }} />
      )}
      {POPUP_LANGS.map((l) => (
        <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} lang={l.code} data-lang={l.code}
          className={`hiw-lang${lang === l.code ? ' on' : ''}${bead ? ' beaded' : ''}`} onClick={() => pick(l.code)}>{l.name}</button>
      ))}
    </div>
  );
}
