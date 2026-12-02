import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, Copy, MonitorSmartphone } from 'lucide-react';
import AppBar, { BarButton } from '../../components/ui/AppBar';
import Dialog from '../../components/ui/Dialog';
import { B2B_LINKS } from '../../components/ui/b2bLinks';
import { expireVendorSession, loginPath } from '../../utils/auth';
import KioskQr from '../Kiosk/KioskQr';
import { kioskSettings, saveKioskSettings, signOutAllKiosks } from '../Kiosk/kioskApi';

/**
 * Shop kiosk (B2B portal): which Inventory shop the big screen shows, its 6-digit PIN, the link/QR to
 * open on the screen, and "Sign out all kiosks". The PIN is checked by our backend; it is never shown
 * again after saving and never kept on the kiosk.
 */
const CODE = /^[a-z0-9][a-z0-9_-]{1,63}$/i;
const field = 'w-full h-11 rounded-lg border border-line bg-white px-3 text-[14px] outline-none focus:border-ink transition-colors';

export default function KioskSettings() {
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true });
  const [shopCode, setShopCode] = useState('');
  const [shopSlug, setShopSlug] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem('vendor_token');
    localStorage.removeItem('vendor_data');
    localStorage.removeItem('portal_type');
    navigate('/');
  };
  const sendToLogin = () => {
    expireVendorSession();
    navigate(loginPath(), { replace: true, state: { returnTo: '/vendor/kiosk' } });
  };

  const load = async () => {
    const r = await kioskSettings();
    if (r.status === 401) { sendToLogin(); return; }
    if (r.status !== 200) { setState({ loading: false, failed: true }); return; }
    setState({ loading: false, ...r.body });
    if (r.body.configured) { setShopCode(r.body.shopCode); setShopSlug(r.body.shopSlug || ''); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const configured = !!state.configured;
  const link = configured ? `${window.location.origin}/kiosk/${encodeURIComponent(state.shopCode)}` : '';

  const save = async () => {
    setError(''); setSaved('');
    if (!CODE.test(shopCode.trim())) { setError('Enter your shop code from Scaleezy Inventory (letters, numbers, - or _).'); return; }
    if (shopSlug.trim() && !CODE.test(shopSlug.trim())) { setError('The online shop name can only have letters, numbers, - or _.'); return; }
    if (!configured || pin || pin2) {
      if (!/^\d{6}$/.test(pin)) { setError('Choose a PIN of exactly 6 digits.'); return; }
      if (pin !== pin2) { setError('The two PINs do not match.'); return; }
    }
    setBusy(true);
    const r = await saveKioskSettings({ shopCode: shopCode.trim(), shopSlug: shopSlug.trim(), ...(pin ? { pin } : {}) });
    setBusy(false);
    if (r.status === 401) { sendToLogin(); return; }
    if (r.status !== 200) { setError(r.body?.error || 'Could not save. Please try again.'); return; }
    setPin(''); setPin2('');
    setState(s => ({ ...s, ...r.body, configured: true }));
    setSaved(r.body.signedOutKiosks ? 'Saved. Kiosks that were open need the new PIN now.' : 'Saved.');
  };

  const signOutAll = async () => {
    setConfirmOut(false);
    const r = await signOutAllKiosks();
    if (r.status === 401) { sendToLogin(); return; }
    setSaved(r.status === 200 ? 'Every kiosk is signed out. Staff type the PIN to start again.' : '');
    if (r.status !== 200) setError('Could not sign the kiosks out. Please try again.');
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the link is on screen */ }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-paper font-sans text-ink antialiased">
      <AppBar homeTo="/vendor/catalog" links={B2B_LINKS} right={<BarButton onClick={handleLogout}>Sign out</BarButton>} />

      <main className="flex-1 w-full max-w-[960px] mx-auto px-4 md:px-6 py-6 md:py-10">
        <p className="text-[12px] uppercase tracking-[0.14em] text-muted">Shop kiosk</p>
        <h1 className="font-serif text-[30px] md:text-[38px] leading-tight mt-1">A try-on screen for your shop floor</h1>
        <p className="text-[14px] text-muted mt-2 max-w-[560px]">Shoppers pick up to four of your pieces, take one photo, and see themselves in all of them. Staff unlock the screen with the PIN you set here.</p>

        {state.loading ? (
          <div className="mt-8 h-64 rounded-xl bg-white border border-line animate-pulse" />
        ) : state.failed ? (
          <div className="mt-8 rounded-xl bg-white border border-line p-6">
            <p className="text-[14px]">The kiosk settings could not be loaded.</p>
            <button type="button" onClick={() => { setState({ loading: true }); load(); }} className="mt-3 h-10 px-4 rounded-lg border border-line text-[13.5px] font-medium hover:border-ink">Try again</button>
          </div>
        ) : (
          <div className="mt-8 grid md:grid-cols-[1fr_320px] gap-6 items-start">
            <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-white border border-line">
              <div className="p-5 md:p-6 border-b border-line">
                <h2 className="text-[15px] font-semibold">Your shop</h2>
                <label className="block mt-4">
                  <span className="text-[13px] font-medium">Shop code</span>
                  <input value={shopCode} onChange={(e) => setShopCode(e.target.value)} className={`${field} mt-1.5 font-mono`} placeholder="e.g. sphl" autoComplete="off" spellCheck={false} />
                  <span className="block text-[12px] text-muted mt-1">The shop code from Scaleezy Inventory. The kiosk shows that shop's pieces.</span>
                </label>
                <label className="block mt-4">
                  <span className="text-[13px] font-medium">Online shop name <span className="text-muted font-normal">· only if different</span></span>
                  <input value={shopSlug} onChange={(e) => setShopSlug(e.target.value)} className={`${field} mt-1.5 font-mono`} placeholder={shopCode || 'same as the shop code'} autoComplete="off" spellCheck={false} />
                </label>
              </div>
              <div className="p-5 md:p-6">
                <h2 className="text-[15px] font-semibold">{configured ? 'Change the PIN' : 'Kiosk PIN'}</h2>
                <p className="text-[12.5px] text-muted mt-1">{configured ? 'Leave empty to keep the current PIN. A new PIN signs every open kiosk out.' : '6 digits. Staff type it on the screen to unlock it.'}</p>
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" type="password" autoComplete="new-password" placeholder="New PIN" aria-label="New PIN" className={`${field} ${pin ? 'tracking-[0.3em]' : ''}`} />
                  <input value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" type="password" autoComplete="new-password" placeholder="PIN again" aria-label="PIN again" className={`${field} ${pin2 ? 'tracking-[0.3em]' : ''}`} />
                </div>
                {error && <p role="alert" className="text-[13px] text-accent-dark mt-3">{error}</p>}
                {saved && <p role="status" className="text-[13px] text-ink mt-3 flex items-center gap-1.5"><Check className="w-4 h-4" />{saved}</p>}
                <motion.button whileTap={{ scale: 0.98 }} type="button" onClick={save} disabled={busy}
                  className="mt-4 h-11 w-full md:w-auto px-6 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:opacity-60">
                  {busy ? 'Saving…' : configured ? 'Save changes' : 'Set up the kiosk'}
                </motion.button>
              </div>
            </motion.section>

            <motion.aside initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="rounded-xl bg-white border border-line p-5 md:p-6">
              {configured ? (
                <>
                  <h2 className="text-[15px] font-semibold">Open it on the big screen</h2>
                  <p className="text-[12.5px] text-muted mt-1">Scan with the screen's camera or type the link in its browser, then enter the PIN.</p>
                  <div className="mt-4 grid place-items-center rounded-lg border border-line p-3 bg-white"><KioskQr text={link} size={220} /></div>
                  <div className="mt-3 flex items-center gap-2">
                    <code className="flex-1 min-w-0 truncate text-[12.5px] bg-paper rounded-md px-2.5 py-2">{link}</code>
                    <button type="button" onClick={copy} aria-label="Copy the kiosk link" className="h-9 w-9 shrink-0 grid place-items-center rounded-md border border-line hover:border-ink">
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                  {state.locked && <p className="text-[12.5px] text-accent-dark mt-3">Too many wrong PINs were typed on a kiosk. It unlocks in a few minutes, or set a new PIN.</p>}
                  <button type="button" onClick={() => setConfirmOut(true)} className="mt-5 h-10 w-full rounded-lg border border-line text-[13.5px] font-medium hover:border-ink">Sign out all kiosks</button>
                </>
              ) : (
                <div className="text-center py-6">
                  <MonitorSmartphone className="w-8 h-8 mx-auto text-muted" />
                  <p className="text-[13.5px] mt-3">Set the shop code and a PIN, and the kiosk link and QR appear here.</p>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </main>

      <Dialog open={confirmOut} onClose={() => setConfirmOut(false)} title="Sign out all kiosks?">
        <p className="text-[14px] text-muted">Every screen running your kiosk goes back to the PIN screen. Shoppers in the middle of a try-on lose it.</p>
        <div className="mt-5 flex gap-2 justify-end">
          <button type="button" onClick={() => setConfirmOut(false)} className="h-10 px-4 rounded-lg text-[13.5px] font-medium hover:bg-paper">Keep them on</button>
          <button type="button" onClick={signOutAll} className="h-10 px-4 rounded-lg bg-ink text-white text-[13.5px] font-medium">Sign out all</button>
        </div>
      </Dialog>
    </div>
  );
}
