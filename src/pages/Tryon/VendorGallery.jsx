import { useState, useEffect, useMemo } from 'react';
import { API_URL } from '../../config';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { getVendorToken, clearVendorSession } from '../../utils/auth';
import { categoryLabel } from '../../utils/categories';
import { GridSkeleton } from '../../components/Skeleton';
import { thumb } from '../../utils/thumb';
import AppBar, { BarButton } from '../../components/ui/AppBar';
import Dialog from '../../components/ui/Dialog';

// Must match the hardcoded vendor ID in backend/index.js
const DEFAULT_VENDOR_ID = 'feb21067-a3ee-4020-b388-16d3a37a29ce';
const TYPES = ['SAREE', 'LEHANGA', 'ANARKALI', 'KURTHI', 'SHARARA'];
const dateOf = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

export default function VendorGallery() {
  const navigate = useNavigate();
  const [generations, setGenerations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [galleryCopied, setGalleryCopied] = useState(false);
  const [previewGen, setPreviewGen] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [tab, setTab] = useState('mine');
  const [type, setType] = useState('ALL');

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const vendor = JSON.parse(localStorage.getItem('vendor_data') || '{}');
  const vendorId = vendor.id || DEFAULT_VENDOR_ID;

  const sendToLogin = () => {
    clearVendorSession();
    navigate('/login', { replace: true, state: { returnTo: '/gallery' } });
  };
  const signOut = () => { clearVendorSession(); navigate('/'); };

  useEffect(() => {
    const token = getVendorToken();
    fetch(`${API_URL}/api/tryon/vendor/generations`, { headers: { Authorization: token ? `Bearer ${token}` : '' } })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) { sendToLogin(); return null; }
        const data = await res.json();
        if (!res.ok || !Array.isArray(data)) throw new Error(`gallery load failed: ${res.status}`);
        return data;
      })
      .then((data) => {
        if (!data) return;
        // Only finished phase-1 drapes with a real result.
        setGenerations(data.filter((g) => g.mode === 'with_garment' && g.phase === 1 && !!g.resultImageUrl));
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to fetch gallery', err);
        setLoadFailed(true);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The master vendor's demo looks come back with everyone's gallery; they get their own tab.
  const mine = useMemo(() => generations.filter((g) => !g.vendorId || g.vendorId === vendorId), [generations, vendorId]);
  const demo = useMemo(() => generations.filter((g) => g.vendorId && g.vendorId !== vendorId), [generations, vendorId]);
  const list = (tab === 'mine' ? mine : demo).filter((g) => type === 'ALL' || (g.category || '').toUpperCase() === type);

  const copy = (text) => navigator.clipboard?.writeText(text).catch(() => {});
  const copyLink = (id) => {
    copy(`${window.location.origin}/tryon/${id}`);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };
  const copyGalleryLink = () => {
    copy(`${window.location.origin}/shop/${vendorId}`);
    setGalleryCopied(true);
    setTimeout(() => setGalleryCopied(false), 2000);
  };

  const confirmDelete = async () => {
    const id = toDelete?.id;
    if (!id) return;
    setDeleting(true);
    try {
      const token = getVendorToken();
      const res = await fetch(`${API_URL}/api/tryon/vendor/generations/${id}`, { method: 'DELETE', headers: { Authorization: token ? `Bearer ${token}` : '' } });
      if (res.status === 401) { sendToLogin(); return; }
      if (res.ok) {
        setGenerations((prev) => prev.filter((g) => g.id !== id));
      } else {
        console.error('Failed to delete', (await res.json().catch(() => ({}))).error);
        setNotice('That look could not be deleted. Please try again.');
      }
    } catch (err) {
      console.error('Error deleting', err);
      setNotice('That look could not be deleted. Please try again.');
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const isMine = (g) => !g.vendorId || g.vendorId === vendorId;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-paper font-sans text-ink antialiased">
      <AppBar
        homeTo="/"
        links={[{ to: '/workspace', label: 'Studio' }, { to: '/gallery', label: 'Gallery' }]}
        right={<BarButton onClick={signOut}>Sign out</BarButton>}
      />

      <div className="bg-white border-b border-line">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 pt-5 pb-4 flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <h1 className="font-serif text-[28px] leading-tight">Gallery</h1>
              <p className="text-[13px] text-muted mt-0.5">Your looks, ready to send to customers.</p>
            </div>
            <button type="button" onClick={copyGalleryLink}
              className="h-10 px-4 rounded-lg border border-ink text-[13.5px] font-medium hover:bg-paper whitespace-nowrap">
              {galleryCopied ? 'Shop link copied' : 'Copy shop link'}
            </button>
          </div>

          <div className="flex items-center gap-5 -mb-4">
            {[['mine', `My looks (${mine.length})`], ['demo', `Demo looks (${demo.length})`]].map(([key, label]) => (
              <button key={key} type="button" onClick={() => setTab(key)}
                className={`pb-3 text-[14px] font-medium border-b-2 -mb-px transition-colors ${tab === key ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 md:px-6 py-5">
        <div className="flex overflow-x-auto no-scrollbar mb-5">
          <div className="inline-flex rounded-lg border border-line bg-white overflow-hidden shrink-0">
            {['ALL', ...TYPES].map((t, i) => (
              <button key={t} type="button" onClick={() => setType(t)}
                className={`px-3.5 py-2 text-[13px] whitespace-nowrap transition-colors ${i ? 'border-l border-line' : ''} ${type === t ? 'bg-ink text-white' : 'text-muted hover:text-ink hover:bg-paper'}`}>
                {t === 'ALL' ? 'All' : categoryLabel(t)}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center"><GridSkeleton /></div>
        ) : loadFailed ? (
          <div className="py-20 text-center">
            <p className="text-[14px] text-muted">Your gallery could not be loaded just now.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 h-10 px-4 rounded-lg border border-ink text-[13.5px] font-medium hover:bg-white">Try again</button>
          </div>
        ) : list.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-[14px] text-muted">
              {tab === 'demo' ? 'No demo looks here.' : type === 'ALL' ? 'No looks yet. Make your first one in the Studio.' : `No ${categoryLabel(type).toLowerCase()} looks yet.`}
            </p>
            {tab === 'mine' && (
              <button type="button" onClick={() => navigate('/workspace')} className="mt-4 h-10 px-5 rounded-lg bg-accent text-white text-[13.5px] font-medium hover:bg-accent-dark">Open Studio</button>
            )}
          </div>
        ) : (
          <div className="grid gap-x-4 gap-y-6" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {list.map((gen) => (
              <article key={gen.id} className="min-w-0">
                <button type="button" onClick={() => setPreviewGen(gen)} className="block w-full" aria-label="View full size">
                  <img src={thumb(gen.resultImageUrl || gen.garmentImageUrl, 480)} alt={categoryLabel(gen.category) || 'Look'} loading="lazy"
                    className="w-full aspect-[3/4] object-cover rounded-lg bg-soft hover:opacity-90 transition-opacity" />
                </button>
                <div className="mt-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium truncate">{categoryLabel(gen.category) || 'Look'}</p>
                    <p className="text-[12px] text-muted">{dateOf(gen.createdAt)}</p>
                  </div>
                  <button type="button" onClick={() => copyLink(gen.id)} className="text-[12.5px] text-muted hover:text-ink whitespace-nowrap pt-0.5">
                    {copiedId === gen.id ? 'Copied' : 'Copy link'}
                  </button>
                </div>
                <button type="button" onClick={() => navigate(`/tryon/${gen.id}`, { state: { fromVendorGallery: true } })}
                  className="mt-2 w-full h-9 rounded-lg border border-line bg-white text-[13px] font-medium hover:border-ink transition-colors">
                  Try it on
                </button>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Full-size view; delete lives here, and only for this account's own looks. */}
      {previewGen && (
        <div className="fixed inset-0 z-[60] bg-ink/90 flex flex-col items-center justify-center gap-4 p-4 sm:p-10" onClick={() => setPreviewGen(null)}>
          <button aria-label="Close" className="absolute top-4 right-4 size-10 grid place-items-center rounded-full text-white/70 hover:text-white hover:bg-white/10"
            onClick={(e) => { e.stopPropagation(); setPreviewGen(null); }}>
            <X className="w-6 h-6" />
          </button>
          <img src={previewGen.resultImageUrl || previewGen.garmentImageUrl} alt="Full size" className="max-w-full max-h-[78vh] object-contain rounded" onClick={(e) => e.stopPropagation()} />
          <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => navigate(`/tryon/${previewGen.id}`, { state: { fromVendorGallery: true } })} className="h-10 px-4 rounded-lg bg-white text-ink text-[13.5px] font-medium">Try it on</button>
            <button type="button" onClick={() => copyLink(previewGen.id)} className="h-10 px-4 rounded-lg border border-white/40 text-white text-[13.5px] font-medium">{copiedId === previewGen.id ? 'Copied' : 'Copy link'}</button>
            {isMine(previewGen) && (
              <button type="button" onClick={() => { setToDelete(previewGen); setPreviewGen(null); }} className="h-10 px-4 rounded-lg text-white/70 hover:text-white text-[13.5px]">Delete</button>
            )}
          </div>
        </div>
      )}

      <Dialog open={!!toDelete} onClose={() => !deleting && setToDelete(null)} title="Delete this look?"
        footer={<>
          <button type="button" onClick={() => setToDelete(null)} disabled={deleting} className="h-11 px-4 rounded-lg border border-line text-ink text-[14px] font-medium hover:bg-paper">Keep it</button>
          <button type="button" onClick={confirmDelete} disabled={deleting} className="h-11 px-4 rounded-lg bg-ink text-white text-[14px] font-medium disabled:opacity-60">{deleting ? 'Deleting' : 'Delete look'}</button>
        </>}>
        The look leaves your gallery and your catalogue, and its customer link stops working. This cannot be undone.
      </Dialog>

      {notice && (
        <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-ink text-white text-[13px] rounded-lg px-4 py-2.5 shadow-lg">{notice}</div>
      )}
    </div>
  );
}
