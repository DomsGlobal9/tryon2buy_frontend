import { useMemo } from 'react';
import { BrowserQRCodeSvgWriter } from '@zxing/browser';

/** A QR code drawn on the screen itself; nothing is sent anywhere to make it. */
export default function KioskQr({ text, size = 300 }) {
  const markup = useMemo(() => {
    try {
      const svg = new BrowserQRCodeSvgWriter().write(text, size, size);
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'QR code to take your try-ons home');
      return svg.outerHTML;
    } catch { return ''; }
  }, [text, size]);
  if (!markup) return null;
  return <div className="k-qr-code" dangerouslySetInnerHTML={{ __html: markup }} />;
}
