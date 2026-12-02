import React from 'react';
import { Mail } from 'lucide-react';
import Dialog from './ui/Dialog';

/**
 * Out of credits. No count in the wording: the allowance lives on the server and can change
 * without this file knowing (it once said "5" while every allowance was 10).
 */
export default function VendorUpgradeModal({ isOpen, onClose, userType = 'vendor' }) {
  const customer = userType === 'customer';
  return (
    <Dialog open={isOpen} onClose={onClose} title={customer ? 'This shop\'s free try-ons are used' : 'You have used your free try-ons'}>
      <p className="text-[14px] text-muted leading-relaxed">
        {customer
          ? 'The free try-ons for this shop have all been used. Please ask the boutique for more.'
          : 'Move to the Unlimited plan to keep making looks for your customers. Write to us and we will set it up.'}
      </p>
      <div className="mt-5 flex flex-col gap-2">
        {customer ? (
          <button type="button" onClick={onClose} className="h-11 w-full rounded-lg bg-ink text-white text-[14px] font-medium">OK</button>
        ) : (
          <>
            <button type="button" onClick={() => { onClose(); window.location.href = 'mailto:info@tryon2buy.com?subject=Upgrade%20to%20Unlimited'; }}
              className="h-11 w-full rounded-lg bg-accent text-white text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:bg-accent-dark">
              <Mail className="w-4 h-4" />Ask for the Unlimited plan
            </button>
            <button type="button" onClick={onClose} className="h-10 w-full rounded-lg text-[13.5px] text-muted hover:text-ink">Not now</button>
          </>
        )}
      </div>
    </Dialog>
  );
}
