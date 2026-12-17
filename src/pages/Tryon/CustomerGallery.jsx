import { RiseIn, Lightbox } from '../../components/ui/motionKit';
import TypeFilter from '../../components/ui/TypeFilter';
import React, { useState, useEffect, useMemo } from 'react';
import { API_URL } from '../../config';
import { useParams, useNavigate } from 'react-router-dom';
import { Copy, Check, Eye } from 'lucide-react';
import ErrorScreen, { NETWORK_PROBLEM } from '../../components/ErrorScreen';
import { BrandLoader } from '../../components/RouteLoading';
import { thumb } from '../../utils/thumb';
import { userFacingError } from '../../utils/generationRecovery';
import { categoryLabel } from '../../utils/categories';
import HowItWorks from '../../components/ui/HowItWorks';

const TYPES = ['SAREE', 'LEHANGA', 'ANARKALI', 'KURTHI', 'SHARARA'];

export default function CustomerGallery() {
  const { vendorId } = useParams();
  const navigate = useNavigate();

  const [previewGen, setPreviewGen] = useState(null);
  const [generations, setGenerations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [type, setType] = useState('ALL');

  const copyLink = (id) => {
    navigator.clipboard?.writeText(`${window.location.origin}/tryon/${id}`).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  useEffect(() => {
    fetch(`${API_URL}/api/tryon/vendor/${vendorId}/gallery`)
      .then(res => {
        if (res.status === 404) throw userFacingError("We couldn't find this shop's collection. Please check the link.");
        if (!res.ok) throw new Error(`gallery ${res.status}`);
        return res.json();
      })
      .then(data => {
        // Only looks with a finished picture.
        setGenerations((data.generations || []).filter(g => !!g.resultImageUrl));
        setLoading(false);
      })
      .catch(err => {
        console.error('[CustomerGallery] load failed', err);
        setError(err.isUserFacing ? err.message : NETWORK_PROBLEM);
        setLoading(false);
      });
  }, [vendorId]);

  // Only the outfit types this shop actually has.
  const types = useMemo(() => TYPES.filter(t => generations.some(g => (g.category || '').toUpperCase() === t)), [generations]);
  const shown = type === 'ALL' ? generations : generations.filter(g => (g.category || '').toUpperCase() === type);

  if (error) {
    return <ErrorScreen message={error} onRetry={error === NETWORK_PROBLEM ? () => window.location.reload() : undefined} />;
  }

  return (
    <div className="bg-paper min-h-[100dvh] font-sans text-ink flex flex-col">
      <header className="h-14 shrink-0 bg-white border-b border-line flex items-center px-4 md:px-6">
        <button type="button" onClick={() => navigate('/')} aria-label="TryOn2Buy home" className="relative tap-target">
          <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-6 md:h-9 object-contain" />
        </button>
        <span className="flex-1" />
        <HowItWorks page="shop" />
      </header>

      <main className="w-full max-w-[1120px] mx-auto px-4 md:px-6 py-6 md:py-10">
        <h1 className="font-serif text-[28px] md:text-[34px] leading-tight">The collection</h1>
        <p className="text-[14px] text-muted mt-1">Pick a piece you love and see how it looks on you.</p>

        {types.length > 1 && (
          <TypeFilter className="mt-5" types={types} value={type} onChange={setType} />
        )}

        {loading ? (
          <BrandLoader lines={['Opening the shop…', 'Pressing the pleats…', 'Pinning the drape…']} />
        ) : shown.length === 0 ? (
          <div className="mt-16 text-center">
            <p className="font-serif text-[22px]">Nothing here yet</p>
            <p className="text-[14px] text-muted mt-1">New pieces will appear here as the shop adds them.</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-6 md:gap-x-5 md:gap-y-8">
            {shown.map((gen, i) => {
              const name = gen.title || categoryLabel(gen.category) || 'This look';
              const tryOn = () => navigate(`/tryon/${gen.id}`, { state: { fromGallery: true } });
              return (
                <RiseIn key={gen.id} index={i} className="flex flex-col">
                  <div className="relative">
                    <button type="button" onClick={tryOn} aria-label={`Try on ${name}`} className="block w-full rounded-lg overflow-hidden shimmer">
                      <img src={thumb(gen.resultImageUrl || gen.garmentImageUrl, 480)} alt={name} loading="lazy"
                        className="w-full aspect-[3/4] object-cover transition-transform duration-500 hover:scale-[1.03]" />
                    </button>
                    <button type="button" onClick={() => setPreviewGen(gen)} aria-label={`View ${name} full size`}
                      className="absolute top-2 right-2 size-9 rounded-full bg-white/90 grid place-items-center shadow-sm text-ink hover:bg-white">
                      <Eye className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                  <div className="mt-2 min-w-0">
                    <p className="text-[14px] font-medium truncate">{name}</p>
                    {gen.title && <p className="text-[12.5px] text-muted">{categoryLabel(gen.category)}</p>}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" onClick={tryOn} className="flex-1 h-10 rounded-lg bg-accent text-white text-[13.5px] font-medium hover:bg-accent-dark">
                      Try it on
                    </button>
                    <button type="button" onClick={() => copyLink(gen.id)} aria-label={copiedId === gen.id ? 'Link copied' : 'Copy link'} title={copiedId === gen.id ? 'Link copied' : 'Copy link'}
                      className="size-10 shrink-0 grid place-items-center rounded-lg border border-line bg-white text-ink hover:border-ink">
                      {copiedId === gen.id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </RiseIn>
              );
            })}
          </div>
        )}
      </main>

      {/* A closer look before trying it on: tap or pinch to zoom. */}
      <Lightbox zoomable open={!!previewGen} src={previewGen ? (previewGen.resultImageUrl || previewGen.garmentImageUrl) : ''}
        alt={previewGen ? `${previewGen.title || categoryLabel(previewGen.category) || 'This look'}, full size` : 'Full size'} onClose={() => setPreviewGen(null)}
        actions={previewGen && (<>
          <button type="button" onClick={() => navigate(`/tryon/${previewGen.id}`, { state: { fromGallery: true } })} className="h-10 px-5 rounded-lg bg-white text-ink text-[13.5px] font-medium">Try it on</button>
          <button type="button" onClick={() => copyLink(previewGen.id)} className="h-10 px-4 rounded-lg border border-white/40 text-white text-[13.5px] font-medium">{copiedId === previewGen.id ? 'Copied' : 'Copy link'}</button>
        </>)} />
    </div>
  );
}
