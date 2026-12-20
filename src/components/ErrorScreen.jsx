import { Link } from 'react-router-dom';

/** A full-page problem a visitor can act on: what happened, and a way out. Calm, not alarming. */
export default function ErrorScreen({ message, onRetry }) {
  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col font-sans text-ink">
      <header className="h-14 shrink-0 bg-white border-b border-line flex items-center px-4 md:px-6">
        <Link to="/" aria-label="TryOn2Buy home" className="relative tap-target"><img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-6 md:h-9 object-contain" /></Link>
      </header>
      <main className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
        <h1 className="font-serif text-[28px] leading-tight">Something is not quite right</h1>
        <p role="alert" className="text-[14px] text-muted max-w-sm leading-relaxed">{message}</p>
        <div className="flex flex-wrap justify-center gap-2.5">
          {onRetry && (
            <button type="button" onClick={onRetry} className="h-11 px-5 rounded-lg border border-ink text-[14px] font-medium hover:bg-white">
              Try again
            </button>
          )}
          <Link to="/" className="h-11 px-5 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark inline-flex items-center">
            Go to home
          </Link>
        </div>
      </main>
    </div>
  );
}

export const NETWORK_PROBLEM = "We couldn't reach TryOn2Buy. Check your connection and try again.";
