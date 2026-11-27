import React, { useState, useEffect } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_URL } from '../../config';
import VendorProfileModal from '../../components/VendorProfileModal';
import { expireVendorSession, loginPath } from '../../utils/auth';
import { categoryLabel } from '../../utils/categories';
import { GridSkeleton } from '../../components/Skeleton';
import { thumb } from '../../utils/thumb';
import AppBar, { BarButton } from '../../components/ui/AppBar';
import Dialog from '../../components/ui/Dialog';
import { B2B_LINKS } from '../../components/ui/b2bLinks';

const VendorCatalog = () => {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [allowedCategories, setAllowedCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [productToDelete, setProductToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [previewProduct, setPreviewProduct] = useState(null);
  // Set when the catalogue could not be loaded. An empty list here used to read as "my
  // products were deleted" when the login had only expired or the server was down.
  const [loadFailed, setLoadFailed] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem('vendor_token');
    localStorage.removeItem('vendor_data');
    localStorage.removeItem('portal_type');
    navigate('/');
  };

  const sendToLogin = () => {
    expireVendorSession();
    navigate(loginPath(), { replace: true, state: { returnTo: '/vendor/catalog' } });
  };

  const fetchData = async () => {
    setLoadFailed(false);
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('vendor_token')}` };
      const [productsRes, profileRes] = await Promise.all([
        fetch(`${API_URL}/api/tryon/catalog/products`, { headers }),
        fetch(`${API_URL}/api/tryon/vendor/profile`, { headers })
      ]);
      if (productsRes.status === 401) return sendToLogin();
      const productsData = await productsRes.json().catch(() => null);
      if (!productsRes.ok || !Array.isArray(productsData)) throw new Error(`catalog ${productsRes.status}`);
      setProducts(productsData);
      const profileData = await profileRes.json().catch(() => ({}));
      if (profileData.allowedCategories) setAllowedCategories(profileData.allowedCategories);
    } catch (err) {
      console.error('Failed to fetch catalog or profile', err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchData(); }, []);

  const getProductId = (product) => product.sku ? product.sku.toUpperCase() : `PRD-${product.id.split('-')[0].toUpperCase()}`;

  const filteredProducts = products.filter(product => {
    const q = searchQuery.toLowerCase();
    const matchesSearch = product.title.toLowerCase().includes(q) || getProductId(product).toLowerCase().includes(q);
    const matchesCategory = selectedCategory === 'ALL' || product.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const categories = allowedCategories.length ? allowedCategories : [...new Set(products.map(p => p.category))];

  const confirmDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch(`${API_URL}/api/tryon/catalog/products/${productToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('vendor_token')}` }
      });
      if (res.status === 401) return sendToLogin();
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `delete ${res.status}`);
      setProducts(products.filter(p => p.id !== productToDelete.id));
      setProductToDelete(null);
    } catch (err) {
      console.error(err);
      setDeleteError('This product could not be deleted just now. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-paper font-sans text-ink">
      <AppBar
        homeTo="/vendor/catalog"
        links={B2B_LINKS}
        right={<>
          <span className="hidden md:inline"><BarButton onClick={() => setIsProfileModalOpen(true)}>Business profile</BarButton></span>
          <BarButton onClick={handleLogout}>Sign out</BarButton>
        </>}
      />

      <div className="bg-white border-b border-line px-4 md:px-6 py-3 flex flex-col md:flex-row md:items-center gap-3">
        <label className="relative md:w-80">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text" placeholder="Search by name or SKU" value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-line bg-paper text-[14px] placeholder:text-muted focus:outline-none focus:border-ink"
          />
        </label>
        <div className="flex rounded-lg border border-line overflow-x-auto no-scrollbar w-full md:w-auto">
          {['ALL', ...categories].map((cat, i) => (
            <button key={cat} type="button" onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 h-9 text-[13px] whitespace-nowrap ${i ? 'border-l border-line' : ''} ${selectedCategory === cat ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
              {cat === 'ALL' ? 'All' : categoryLabel(cat)}
            </button>
          ))}
        </div>
        <span className="md:ml-auto text-[13px] text-muted">{filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}</span>
      </div>

      <main className="flex-1 px-4 md:px-6 py-5">
        {loading && <GridSkeleton />}

        {!loading && loadFailed && (
          <div className="max-w-md mx-auto text-center py-16">
            <h3 className="font-serif text-[24px] mb-1">The catalog didn't load</h3>
            <p className="text-[14px] text-muted mb-5">Your products are safe. Check the connection and try again.</p>
            <button onClick={() => { setLoading(true); fetchData(); }} className="h-11 px-5 rounded-lg bg-ink text-white text-[14px] font-medium">Try again</button>
          </div>
        )}

        {!loading && !loadFailed && products.length === 0 && (
          <div className="max-w-md mx-auto text-center py-16">
            <h3 className="font-serif text-[24px] mb-1">No products yet</h3>
            <p className="text-[14px] text-muted mb-5">Add a garment's photos and we'll make a model photo you can try on customers.</p>
            <button onClick={() => navigate('/vendor/upload')} className="h-11 px-5 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark">Add your first product</button>
          </div>
        )}

        {!loading && products.length > 0 && filteredProducts.length === 0 && (
          <div className="text-center py-16">
            <p className="text-[14px] text-muted mb-3">Nothing matches that search.</p>
            <button onClick={() => { setSearchQuery(''); setSelectedCategory('ALL'); }} className="text-[14px] text-accent font-medium">Show all products</button>
          </div>
        )}

        {!loading && filteredProducts.length > 0 && (
          <div className="grid gap-4 md:gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
            {filteredProducts.map((product) => {
              const imageUrl = product.primaryAsset?.imageUrl;
              return (
                <article key={product.id} className="group">
                  <button type="button" onClick={() => setPreviewProduct(product)} className="block w-full aspect-[3/4] rounded-lg overflow-hidden bg-soft" aria-label={`View ${product.title}`}>
                    {imageUrl && <img src={thumb(imageUrl, 480)} alt="" loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />}
                  </button>
                  <div className="mt-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium truncate">{product.title}</p>
                      <p className="text-[12px] text-muted truncate">{categoryLabel(product.category)} · {getProductId(product)}</p>
                    </div>
                    <button type="button" onClick={() => product.primaryAssetId && navigate(`/vendor/preview/${product.primaryAssetId}`)}
                      className="shrink-0 h-8 px-3 rounded-md bg-ink text-white text-[13px] font-medium hover:bg-black">Open</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={!!previewProduct} onClose={() => setPreviewProduct(null)} title={previewProduct?.title || ''} wide
        footer={previewProduct && <>
          <button type="button" onClick={() => { const p = previewProduct; setPreviewProduct(null); setDeleteError(''); setProductToDelete(p); }}
            className="h-11 px-4 rounded-lg text-[14px] font-medium text-muted hover:text-ink hover:bg-soft flex items-center gap-2"><Trash2 className="w-4 h-4" />Delete</button>
          <button type="button" onClick={() => navigate(`/vendor/preview/${previewProduct.primaryAssetId}`)}
            className="h-11 px-5 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark">Open fitting</button>
        </>}>
        {previewProduct && (
          <>
            <p className="mb-3">{categoryLabel(previewProduct.category)} · {getProductId(previewProduct)}</p>
            {previewProduct.primaryAsset?.imageUrl && <img src={previewProduct.primaryAsset.imageUrl} alt={previewProduct.title} className="w-full max-h-[62vh] object-contain rounded-lg bg-soft" />}
          </>
        )}
      </Dialog>

      <Dialog open={!!productToDelete} onClose={() => !isDeleting && setProductToDelete(null)} title="Delete this product?"
        footer={<>
          <button type="button" onClick={() => setProductToDelete(null)} disabled={isDeleting} className="h-11 px-4 rounded-lg border border-line text-[14px] font-medium hover:bg-paper">Keep it</button>
          <button type="button" onClick={confirmDelete} disabled={isDeleting} className="h-11 px-5 rounded-lg bg-ink text-white text-[14px] font-medium disabled:opacity-60">{isDeleting ? 'Deleting' : 'Delete'}</button>
        </>}>
        <strong className="text-ink">{productToDelete?.title}</strong> and the try-ons made from it will be removed from your catalog.
        {deleteError && <p role="alert" className="mt-3 text-accent-dark">{deleteError}</p>}
      </Dialog>

      <VendorProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
    </div>
  );
};

export default VendorCatalog;
