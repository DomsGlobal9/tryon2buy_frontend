import { useEffect, useState } from 'react';

/**
 * The language of the "How it works" pop-ups (16 Dec 2026, owner: "all how it works also should be in all langs",
 * "same pass to all modules"). The same five languages and the same saved key as Scaleezy Inventory's Help Center, so a
 * shopkeeper who picked Telugu there gets Telugu here too (same browser). Screen and button names stay in English in
 * every language: the app itself is in English.
 *
 * Translations live in help/i18n/<lang>.js (same keys and shape as help/howItWorks.js) and load only when chosen.
 */
export const POPUP_LANGS = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'te', name: 'తెలుగు' },
  { code: 'ta', name: 'தமிழ்' },
  { code: 'kn', name: 'ಕನ್ನಡ' },
];
export const LANG_KEY = 'scaleezy_help_lang';
const CHANGED = 'scaleezy:help-lang';
const known = (code) => POPUP_LANGS.some((l) => l.code === code);

export function getLang() {
  try { const v = localStorage.getItem(LANG_KEY); return known(v) ? v : 'en'; } catch { return 'en'; }
}
export function setLang(code) {
  if (!known(code)) return;
  try { localStorage.setItem(LANG_KEY, code); } catch { /* storage unavailable: this page only */ }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: code }));
}
/** [language, setLanguage], kept in step across every open pop-up and other tabs. */
export function useHelpLang() {
  const [lang, set] = useState(getLang);
  useEffect(() => {
    const sync = () => set(getLang());
    window.addEventListener(CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(CHANGED, sync); window.removeEventListener('storage', sync); };
  }, []);
  return [lang, setLang];
}

/** The pop-up's own words (same table as Inventory). */
const CHROME = {
  en: { steps: 'Steps', good: 'Good to know', ok: 'Got it', language: 'Language', close: 'Close' },
  hi: { steps: 'स्टेप', good: 'जानने लायक', ok: 'ठीक है', language: 'भाषा', close: 'बंद करें' },
  te: { steps: 'స్టెప్‌లు', good: 'తెలుసుకోవాల్సినవి', ok: 'సరే', language: 'భాష', close: 'మూసివేయండి' },
  ta: { steps: 'படிகள்', good: 'தெரிந்துகொள்ள வேண்டியவை', ok: 'சரி', language: 'மொழி', close: 'மூடு' },
  kn: { steps: 'ಹಂತಗಳು', good: 'ತಿಳಿದುಕೊಳ್ಳಬೇಕಾದದ್ದು', ok: 'ಸರಿ', language: 'ಭಾಷೆ', close: 'ಮುಚ್ಚಿ' },
};
export const chrome = (lang, key) => CHROME[lang]?.[key] ?? CHROME.en[key];

const loaders = import.meta.glob('./i18n/*.js', { import: 'default' });
const cache = new Map();
/** Every pop-up in one language (null for English or a language not written yet). */
export function popupsIn(lang) {
  const key = `./i18n/${lang}.js`;
  if (lang === 'en' || !loaders[key]) return Promise.resolve(null);
  if (!cache.has(lang)) cache.set(lang, loaders[key]().catch(() => { cache.delete(lang); return null; }));
  return cache.get(lang);
}

/** A translation is used only when it is whole: the same number of steps and lines as the English, nothing blank. */
export function wholeOrEnglish(en, t) {
  if (!en || !t) return en;
  const sameSteps = Array.isArray(t.steps) && t.steps.length === en.steps.length && t.steps.every((s) => s?.b?.trim() && typeof s.t === 'string');
  const sameGood = (en.good?.length ?? 0) === 0
    ? !t.good?.length
    : Array.isArray(t.good) && t.good.length === en.good.length && t.good.every((g) => typeof g === 'string' && g.trim());
  if (!t.title?.trim() || !t.summary?.trim() || !sameSteps || !sameGood) return en;
  return t;
}
