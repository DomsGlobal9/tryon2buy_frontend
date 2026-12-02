import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Check, ChevronDown } from 'lucide-react';

/**
 * The kiosk's "visual cards" filters (Dec 2026). Every filter here comes from Inventory's facets, so
 * a new occasion, fabric or budget band added there shows up on its own.
 *   - Occasion: picture cards, each showing a real piece from the shop for that occasion, with a count.
 *   - Budget (any "bands" facet): one strip split into price bands.
 *   - Everything else (fabric, craft, saree type…): small buttons that open a short list.
 * A chosen value fills its card, band or button in ink; the ✕ on a button removes just that one.
 */

const same = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
const titleCase = (s) => String(s || '').replace(/\b\w/g, c => c.toUpperCase());
const k = (n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k`.replace('.0k', 'k') : String(n));
/** "5000-10000" -> "₹5k–10k", "0-5000" -> "Under ₹5k", "50000-" -> "₹50k+" */
function bandText(v) {
  const m = /^(\d*)-(\d*)$/.exec(String(v.value));
  if (!m) return v.label || titleCase(v.value);
  const lo = Number(m[1] || 0), hi = m[2] ? Number(m[2]) : null;
  if (!lo && hi) return `Under ₹${k(hi)}`;
  if (hi == null) return `₹${k(lo)}+`;
  return `₹${k(lo)}–${k(hi)}`;
}
const valueText = (f, v) => (f.kind === 'bands' ? bandText(v) : (v.label || titleCase(v.value)));

export default function KioskFilters({ facets, extra, setExtra, pool, reduce, anyFilter, onClearAll }) {
  const occasion = facets.find(f => f.key === 'occasion' && f.values.length) || null;
  const bands = facets.filter(f => f !== occasion && f.kind === 'bands' && f.values.length);
  const lists = facets.filter(f => f !== occasion && !bands.includes(f) && f.values.length);
  const choose = (key, value) => setExtra(e => ({ ...e, [key]: same(e[key], value) ? '' : value }));
  const clear = (key) => setExtra(e => ({ ...e, [key]: '' }));
  const [open, setOpen] = useState(null);                  // { key, rect } of the button whose list is open

  // One real piece per occasion card, a different one for each card where the shop has enough.
  const pictures = useMemo(() => {
    if (!occasion) return {};
    const used = new Set(), out = {};
    for (const v of occasion.values) {
      const fits = (pool || []).filter(p => [].concat(p.occasions ?? p.occasion ?? []).some(o => same(o, v.value)) && p.imageUrl);
      const pick = fits.find(p => !used.has(p.productCode)) || fits[0];
      if (pick) { used.add(pick.productCode); out[v.value] = pick.imageUrl; }
    }
    return out;
  }, [occasion, pool]);

  return (
    <div className="k-filters" aria-label="Filters">
      {occasion && (
        <div className="k-occ" role="radiogroup" aria-label={occasion.label}>
          {occasion.values.map(v => {
            const on = same(extra[occasion.key], v.value);
            return (
              <button key={v.value} type="button" role="radio" aria-checked={on} disabled={v.count === 0 && !on}
                onClick={() => choose(occasion.key, v.value)} className={`k-occ-card ${on ? 'k-occ-on' : ''}`}>
                <span className="k-occ-im">
                  {pictures[v.value] ? <img src={pictures[v.value]} alt="" draggable={false} loading="lazy" /> : <span className="k-occ-blank" />}
                  {on && <span className="k-occ-tick"><Check /></span>}
                </span>
                <span className="k-occ-name k-serif">{v.label || titleCase(v.value)}</span>
                <span className="k-occ-count">{v.count === 1 ? '1 piece' : `${v.count ?? 0} pieces`}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Budget + the list buttons: one swipeable row on an upright screen, stacked in the landscape sidebar. */}
      <div className="k-tools">
      {bands.map(f => (
        <div key={f.key} className="k-band" role="radiogroup" aria-label={f.label}>
          <span className="k-band-label k-serif">{f.label}</span>
          <div className="k-band-strip">
            {f.values.map(v => {
              const on = same(extra[f.key], v.value);
              return (
                <button key={v.value} type="button" role="radio" aria-checked={on} disabled={v.count === 0 && !on}
                  onClick={() => choose(f.key, v.value)} className={`k-band-seg ${on ? 'k-band-on' : ''}`}>
                  {bandText(v)}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {(lists.length > 0 || anyFilter) && (
        <div className="k-drops">
          {lists.map(f => {
            const chosen = extra[f.key] ? f.values.find(v => same(v.value, extra[f.key])) : null;
            const isOpen = open?.key === f.key;
            return (
              <span key={f.key} className={`k-drop ${chosen ? 'k-drop-on' : ''} ${isOpen ? 'k-drop-open' : ''}`}>
                <button type="button" className="k-drop-btn" aria-haspopup="listbox" aria-expanded={isOpen}
                  onClick={(e) => setOpen(isOpen ? null : { key: f.key, rect: e.currentTarget.parentElement.getBoundingClientRect(), host: e.currentTarget.closest('.k-root') || document.body })}>
                  <span className="k-drop-text">{chosen ? valueText(f, chosen) : f.label}</span>
                  {!chosen && <ChevronDown className="k-drop-chev" />}
                </button>
                {chosen && (
                  <button type="button" className="k-drop-x" aria-label={`Remove ${f.label}: ${valueText(f, chosen)}`} onClick={() => clear(f.key)}><X /></button>
                )}
              </span>
            );
          })}
          {anyFilter && <button type="button" className="k-clear k-drops-clear" onClick={() => { setOpen(null); onClearAll(); }}>Clear all</button>}
        </div>
      )}
      </div>

      <Popover open={open} facet={lists.find(f => f.key === open?.key)} value={open ? extra[open.key] : ''}
        onPick={(v) => { choose(open.key, v); setOpen(null); }} onAny={() => { clear(open.key); setOpen(null); }} onClose={() => setOpen(null)} reduce={reduce} />
    </div>
  );
}

/** The short list under a filter button. Drawn into the kiosk root so no scrolling column can clip it. */
function Popover({ open, facet, value, onPick, onAny, onClose, reduce }) {
  const place = useMemo(() => {
    if (!open) return null;
    const r = open.rect, vw = window.innerWidth, vh = window.innerHeight, gap = 10, edge = 16;
    const width = Math.min(Math.max(r.width, vw * 0.3, 300), vw - edge * 2);
    const below = vh - r.bottom - gap - edge, above = r.top - gap - edge;
    const down = below >= 260 || below >= above;
    const left = Math.min(Math.max(edge, r.left), vw - width - edge);
    return down ? { left, width, top: r.bottom + gap, maxHeight: below } : { left, width, bottom: vh - r.top + gap, maxHeight: above };
  }, [open]);

  const list = open && facet && place && (
    <div className="k-pop-back" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.div className="k-pop" role="listbox" aria-label={facet.label} style={place}
        initial={reduce ? false : { opacity: 0, y: place.top != null ? -8 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
        <p className="k-pop-head k-serif">{facet.label}</p>
        <button type="button" role="option" aria-selected={!value} className={`k-pop-row ${!value ? 'k-pop-on' : ''}`} onClick={onAny}>
          <span>Any {facet.label.toLowerCase()}</span>{!value && <Check className="k-pop-tick" />}
        </button>
        {facet.values.map(v => {
          const on = same(value, v.value);
          return (
            <button key={v.value} type="button" role="option" aria-selected={on} disabled={v.count === 0 && !on}
              className={`k-pop-row ${on ? 'k-pop-on' : ''}`} onClick={() => onPick(v.value)}>
              <span>{valueText(facet, v)}</span>
              {on ? <Check className="k-pop-tick" /> : <em>{v.count ?? ''}</em>}
            </button>
          );
        })}
      </motion.div>
    </div>
  );
  return list ? createPortal(list, open.host) : null;
}
