import { Delete } from 'lucide-react';

/**
 * An on-screen number pad: a kiosk has no keyboard, and a phone-style pad pops none up either.
 * Used for the staff PIN, the shopper's WhatsApp number and the code sent to it.
 */
export function NumberPad({ value, onChange, max, disabled }) {
  const press = (k) => {
    if (disabled) return;
    if (k === 'del') onChange(value.slice(0, -1));
    else if (k === 'clear') onChange('');
    else if (value.length < max) onChange(value + k);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'];
  return (
    <div className="k-pad" role="group" aria-label="Number pad">
      {keys.map(k => (
        <button key={k} type="button" className={`k-key ${k.length > 1 ? 'k-key-soft' : ''}`} onClick={() => press(k)} disabled={disabled}
          aria-label={k === 'del' ? 'Delete' : k === 'clear' ? 'Clear' : k}>
          {k === 'del' ? <Delete className="k-ico" /> : k === 'clear' ? 'Clear' : k}
        </button>
      ))}
    </div>
  );
}

/** The digits typed so far, as boxes (masked for a PIN). */
export function Digits({ value, length, masked, group }) {
  const cells = Array.from({ length }, (_, i) => value[i] ?? '');
  return (
    <div className="k-digits" aria-live="polite" aria-label={masked ? `${value.length} of ${length} digits` : value}>
      {cells.map((c, i) => (
        <span key={i} className={`k-digit ${c ? 'k-digit-on' : ''} ${group && i > 0 && i % group === 0 ? 'k-digit-gap' : ''}`}>{c ? (masked ? '•' : c) : ''}</span>
      ))}
    </div>
  );
}
