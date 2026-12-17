import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut } from 'lucide-react';
export { LogOut };

/**
 * The one top bar for the signed-in app (Studio, Gallery, B2B Catalog, Upload, Kiosk, fitting), and
 * for a guest in the Studio. Plain text links with an underline for the current page; the right side
 * carries whatever the page needs (credits, account, sign out).
 *
 * Back: only on inner pages that have no tab of their own (the fitting screen), and only when the
 * page names where back goes (`back`). The tab pages (Studio, Gallery, Catalog, Upload, Kiosk) never
 * show it: their tabs already are the way around, and a back arrow there led nowhere useful.
 */
export default function AppBar({ links = [], right = null, homeTo = '/', back = null }) {
  const navigate = useNavigate();
  const showBack = !!back;
  const goBack = () => navigate(back);
  return (
    <header className="shrink-0 bg-white border-b border-line z-30">
    <div className="h-14 flex items-center gap-2 md:gap-5 px-2 md:px-5">
      {showBack && (
        <button type="button" onClick={goBack} aria-label="Back"
          className="relative tap-target size-9 shrink-0 grid place-items-center rounded-full text-ink hover:bg-soft active:scale-95 transition">
          <ArrowLeft className="w-[18px] h-[18px]" />
        </button>
      )}
      <button type="button" onClick={() => navigate(homeTo)} className="shrink-0 relative tap-target" aria-label="TryOn2Buy home">
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-5 md:h-9 object-contain" />
      </button>
      <nav className="hidden lg:flex h-full gap-5">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              `flex items-center h-full whitespace-nowrap text-[14px] font-medium border-b-2 -mb-px transition-colors ${
                isActive ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
              }`}
          >
            {l.label}
          </NavLink>
        ))}
      </nav>
      <div className="flex-1" />
      <div className="flex items-center gap-1 md:gap-3 shrink-0">{right}</div>
    </div>
    {links.length > 1 && (
      <nav className="lg:hidden flex h-10 gap-6 px-4 overflow-x-auto no-scrollbar border-t border-line">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              `flex items-center h-full whitespace-nowrap text-[14px] font-medium border-b-2 -mb-px transition-colors ${
                isActive ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
              }`}
          >
            {l.label}
          </NavLink>
        ))}
      </nav>
    )}
    </header>
  );
}

/** Small text button used on the right of the bar (Sign out, Exit guest mode). */
export function BarButton({ children, icon: Icon, ...props }) {
  return (
    <button type="button" className="h-9 px-2 md:px-3 rounded-md text-[13px] font-medium text-muted hover:text-ink hover:bg-soft transition-colors whitespace-nowrap inline-flex items-center gap-1.5" aria-label={typeof children === 'string' ? children : undefined} {...props}>
      {Icon && <Icon className="w-4 h-4 md:hidden" />}
      <span className={Icon ? 'hidden md:inline' : ''}>{children}</span>
    </button>
  );
}
