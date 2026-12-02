import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { KeyRound, Mail } from 'lucide-react';
import Dialog from './ui/Dialog';

/**
 * @param {'guest' | 'vendor' | 'expired' | 'shopper'} userType
 *   guest   -- a guest used their free try-ons.
 *   vendor  -- a vendor used a credit allowance.
 *   expired -- a vendor's login ran out (never the guest wording for them).
 *   shopper -- someone trying on a shop's garment ran out of free try-ons: a customer, so no
 *              "create a merchant account" and no merchant sign-in.
 * @param {boolean} allowGuest  expired only: offer "carry on as a guest" (pages a shopper can use).
 */
const CONTACT = 'mailto:info@tryon2buy.com?subject=More%20try-on%20credits';

export default function VendorLimitModal({ isOpen, onClose, userType = 'guest', allowGuest = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  // Come back to this exact page after logging in, rather than to the dashboard.
  const goToLogin = () => navigate('/login', { state: { returnTo: location.pathname + location.search } });
  const isShopper = userType === 'shopper';

  const copy = {
    vendor: {
      title: 'You have used your credits',
      text: 'Every try-on credit on your plan is used. Write to us and we will add more for you.',
      primary: 'Write to us', icon: Mail, act: () => { window.location.href = CONTACT; },
    },
    expired: {
      title: 'Please sign in again',
      text: allowGuest ? 'Your sign-in has run out. Sign in again to keep using your account, or carry on as a guest.' : 'Your sign-in has run out. Sign in again to carry on where you were.',
      primary: 'Sign in again', icon: KeyRound, act: goToLogin,
    },
    shopper: {
      title: 'Free try-ons used',
      text: 'You have used the free try-ons on this device. Please ask the shop if you would like to try on more.',
      primary: 'OK', icon: null, act: onClose,
    },
    guest: {
      title: 'Your free try-ons are used',
      // Guest mode is NOT cleared here: the sign-in page ends it once a sign-in succeeds, so
      // backing out of that page leaves a guest still a guest.
      text: 'Create a free merchant account to get more try-ons, keep your looks in a gallery and send them to customers.',
      primary: 'Create a free account', icon: null, act: () => navigate('/login', { state: { isLogin: false, returnTo: location.pathname + location.search } }),
    },
  }[userType] || null;
  if (!copy) return null;
  const Icon = copy.icon;

  return (
    <Dialog open={isOpen} onClose={onClose} title={copy.title}>
      <p className="text-[14px] text-muted leading-relaxed">{copy.text}</p>
      <div className="mt-5 flex flex-col gap-2">
        <button type="button" onClick={copy.act}
          className="h-11 w-full rounded-lg bg-ink text-white text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:bg-black">
          {Icon && <Icon className="w-4 h-4" />}{copy.primary}
        </button>
        {userType === 'guest' && (
          <button type="button" onClick={goToLogin} className="h-10 w-full rounded-lg text-[13.5px] font-medium text-accent hover:bg-paper">I already have an account, sign in</button>
        )}
        {userType === 'expired' && allowGuest && (
          <button type="button" onClick={onClose} className="h-10 w-full rounded-lg border border-line text-[13.5px] font-medium hover:border-ink">Carry on as a guest</button>
        )}
        {!isShopper && userType !== 'expired' && (
          <button type="button" onClick={onClose} className="h-10 w-full rounded-lg text-[13.5px] text-muted hover:text-ink">Not now</button>
        )}
      </div>
    </Dialog>
  );
}
