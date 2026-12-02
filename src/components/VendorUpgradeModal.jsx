import React from 'react';
import { Star } from 'lucide-react';
import { useEscape } from '../utils/useEscape';

export default function VendorUpgradeModal({ isOpen, onClose, userType = 'vendor' }) {
  useEscape(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-[#faf7f2] border border-[#1a1410] max-w-md w-full p-8 md:p-10 relative shadow-2xl text-center rounded-2xl">
        <button 
          onClick={onClose}
          aria-label="Close"
          className="absolute top-6 right-6 text-[#1a1410] hover:text-accent transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
        <div className="mx-auto flex justify-center mb-6">
          <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy Logo" className="h-10 object-contain" />
        </div>
        <h2 className="font-serif text-3xl text-[#1a1410] mb-3">Out of Credits</h2>
        <p className="text-[12px] text-[#5c544d] font-sans leading-relaxed mb-8">
          {/* No count in the wording: it said "5" while every allowance is 10, and the
              number lives on the server, where it can change without this file knowing. */}
          {userType === 'customer'
            ? "The free try-ons for this shop have all been used. Please ask the boutique for more, and keep trying on beautiful outfits."
            : "You've used all of your free merchant try-ons! Subscribe to our Unlimited Plan to keep generating stunning personalized fits for your customers."
          }
        </p>
        <button 
          onClick={() => {
            onClose();
            window.location.href = 'mailto:info@tryon2buy.com?subject=Upgrade%20to%20Unlimited';
          }} 
          className="w-full bg-accent hover:bg-accent-dark text-white py-4 text-[11px] font-bold tracking-[2px] uppercase transition-colors shadow-md"
        >
          Contact Us to Upgrade
        </button>
      </div>
    </div>
  );
}
