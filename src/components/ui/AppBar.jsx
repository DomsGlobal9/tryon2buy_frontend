import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';

/**
 * The one top bar for the signed-in app (Studio, Gallery, B2B Catalog and Add product), and for
 * a guest in the Studio. Plain text links with an underline for the current page; the right side
 * carries whatever the page needs (credits, account, sign out).
 */
export default function AppBar({ links = [], right = null, homeTo = '/' }) {
  const navigate = useNavigate();
  return (
    <header data-appbar className="h-14 shrink-0 bg-white border-b border-line flex items-center gap-3 md:gap-6 px-3 md:px-6 z-30">
      <button type="button" onClick={() => navigate(homeTo)} className="shrink-0" aria-label="TryOn2Buy home">
        <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-6 md:h-9 object-contain" />
      </button>
      <nav className="flex h-full gap-4 md:gap-5 overflow-x-auto no-scrollbar">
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
      <div className="flex items-center gap-3 shrink-0">{right}</div>
    </header>
  );
}

/** Small text button used on the right of the bar (Sign out, Exit guest mode). */
export function BarButton({ children, ...props }) {
  return (
    <button type="button" className="h-9 px-3 rounded-md text-[13px] font-medium text-muted hover:text-ink hover:bg-soft transition-colors whitespace-nowrap" {...props}>
      {children}
    </button>
  );
}
