import React, { useState } from 'react';

/** Warm shapes with a soft light passing over them, where content is about to appear. */
const Block = ({ className = '' }) => <div className={`shimmer rounded-md ${className}`} />;

/**
 * Placeholder tiles shaped like the real grid, so nothing jumps when the looks arrive.
 * `cols` follows the page's own grid classes.
 */
export function GridSkeleton({ count = 8, cols = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4', square = false }) {
  return (
    <div role="status" aria-label="Loading" className={`grid ${cols} gap-3 md:gap-5 w-full`}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-2" style={{ opacity: 1 - i * 0.06 }}>
          <Block className={`${square ? 'aspect-square' : 'aspect-[3/4]'} w-full rounded-lg`} />
          <Block className="h-3 w-2/3" />
        </div>
      ))}
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="min-h-[100dvh] bg-paper">
      <div className="h-14 border-b border-line flex items-center px-4 gap-4">
        <Block className="h-6 w-28" />
        <Block className="h-4 w-16" />
      </div>
      <div className="max-w-md mx-auto px-6 py-8 flex flex-col gap-4">
        <div className="flex gap-4 items-center">
          <Block className="w-20 h-28 shrink-0" />
          <div className="flex-1 flex flex-col gap-2"><Block className="h-3 w-1/2" /><Block className="h-4 w-3/4" /></div>
        </div>
        <Block className="h-40 w-full" />
        <Block className="h-12 w-full" />
      </div>
    </div>
  );
}

/**
 * A picture that shimmers until it has really downloaded, then fades in. Use it for grid
 * thumbnails so a slow connection shows calm placeholders instead of half-drawn boxes.
 */
export function LazyImg({ src, alt = '', className = '', imgClassName = '', ...rest }) {
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);
  return (
    <span className={`relative block overflow-hidden ${className}`}>
      {!loaded && !broken && <span className="shimmer absolute inset-0" aria-hidden="true" />}
      {broken ? (
        <span className="absolute inset-0 grid place-items-center bg-soft text-[12px] text-muted">Photo unavailable</span>
      ) : (
        <img src={src} alt={alt} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} onError={() => setBroken(true)}
          className={`w-full h-full object-cover transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`} {...rest} />
      )}
    </span>
  );
}
