import { useState, useEffect, useRef } from 'react';
import { thumb } from '../../utils/thumb';
import { Upload, Check, Camera, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_URL } from '../../config';
import VendorProfileModal from '../../components/VendorProfileModal';
import { uploadSelfie } from '../../utils/imageUpload';
import { userFacingMessage } from '../../utils/generationRecovery';
import { expireVendorSession, loginPath } from '../../utils/auth';
import { categoryLabel } from '../../utils/categories';
import AppBar, { BarButton, LogOut } from '../../components/ui/AppBar';
import { useIsTouchDevice } from '../../utils/device';
import { B2B_LINKS } from '../../components/ui/b2bLinks';
import HowItWorks from '../../components/ui/HowItWorks';
import PhotoGuide from '../../components/PhotoGuide';

const CATEGORY_SLOTS = {
  SAREE: [
    { id: 'saree', label: 'Saree', required: true },
    { id: 'pallu', label: 'Pallu', required: false },
    { id: 'border', label: 'Border', required: false },
    { id: 'blouse', label: 'Blouse', required: false }
  ],
  LEHANGA: [
    { id: 'full', label: 'Full View', required: true },
    { id: 'top', label: 'Top View', required: true },
    { id: 'bottom', label: 'Bottom View', required: true }
  ],
  ANARKALI: [
    { id: 'full', label: 'Full View', required: true },
    { id: 'top', label: 'Top View', required: true },
    { id: 'bottom', label: 'Bottom View', required: true }
  ],
  SHARARA: [
    { id: 'full', label: 'Full View', required: true },
    { id: 'top', label: 'Top View', required: true },
    { id: 'bottom', label: 'Bottom View', required: true }
  ],
  KURTHI: [
    { id: 'full', label: 'Full View', required: true },
    { id: 'top', label: 'Top View', required: true },
    { id: 'bottom', label: 'Bottom View', required: true }
  ]
};

const VendorUpload = () => {
  const navigate = useNavigate();
  const isTouch = useIsTouchDevice();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Metadata
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  // How to photograph: opened only on request (see components/PhotoGuide).
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideOrigin, setGuideOrigin] = useState(null);
  const guideBtn = useRef(null);
  const openGuide = () => {
    const r = guideBtn.current?.getBoundingClientRect();
    setGuideOrigin(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    setGuideOpen(true);
  };
  const closeGuide = () => { setGuideOpen(false); guideBtn.current?.focus({ preventScroll: true }); };
  const [allowedCategories, setAllowedCategories] = useState([]);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [selectedDupattaStyle, setSelectedDupattaStyle] = useState(null);

  // Uploads
  const [garmentUploads, setGarmentUploads] = useState({});
  const [isUploadingSlot, setIsUploadingSlot] = useState(null);
  const [draggingSlot, setDraggingSlot] = useState(null);

  // Results
  const [generationId, setGenerationId] = useState(null);
  const [resultImage, setResultImage] = useState(null);

  const handleLogout = () => {
    localStorage.removeItem('vendor_token');
    localStorage.removeItem('vendor_data');
    localStorage.removeItem('portal_type');
    navigate('/');
  };

  const fetchAllowedCategories = async () => {
    try {
      const res = await fetch(`${API_URL}/api/tryon/vendor/profile`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('vendor_token')}`
        }
      });
      const data = await res.json();
      if (data.allowedCategories) {
        setAllowedCategories(data.allowedCategories);
        if (data.allowedCategories.length > 0) {
          setCategory(data.allowedCategories[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch profile', err);
    }
  };
  useEffect(() => {
    fetchAllowedCategories();
  }, []);


  const sendToLogin = () => {
    expireVendorSession();
    navigate(loginPath(), { replace: true, state: { returnTo: '/vendor/upload' } });
  };

  const handleGarmentSlotChange = async (slotId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    e.target.value = ''; // Reset input so same file can trigger onChange again

    setIsUploadingSlot(slotId);
    setError(null);
    try {
      // uploadSelfie re-encodes first (so a PDF or unreadable photo is refused with a reason)
      // and checks the reply -- a refused upload used to leave the slot empty with no message.
      const uploaded = await uploadSelfie({
        apiUrl: API_URL,
        file,
        folder: 'garments',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('vendor_token')}` }
      });
      if (uploaded.unauthorized) return sendToLogin();
      // Only the uploaded link is kept: the camera original (often 40 MB) is not needed after this.
      setGarmentUploads(prev => ({ ...prev, [slotId]: { url: uploaded.url } }));
    } catch (error) {
      console.error('Upload failed', error);
      setError(error.isUserFacing ? userFacingMessage(error) : 'That image could not be uploaded. Please try again.');
    } finally {
      setIsUploadingSlot(null);
    }
  };

  const handleDragOver = (e, slotId) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingSlot(slotId);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingSlot(null);
  };

  const handleDrop = (e, slotId) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingSlot(null);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      handleGarmentSlotChange(slotId, { target: { files: [file] } });
    }
  };

  const handleRemoveGarmentSlot = (slotId) => {
    setGarmentUploads(prev => {
      const newUploads = { ...prev };
      delete newUploads[slotId];
      return newUploads;
    });
  };

  const handleGenerate = async () => {
    if (!title || !category) {
      setError('Give the product a name and choose the outfit type.');
      return;
    }

    const activeSlots = CATEGORY_SLOTS[category] || [];
    const missingRequired = activeSlots.some(slot => slot.required && !garmentUploads[slot.id]);
    
    if (missingRequired) {
      setError('Add the remaining garment photos first.');
      return;
    }

    setLoading(true);
    setError(null);

    // Build garment image payload
    let garmentPayload;
    if (category === 'SAREE') {
      // Saree alone stays a plain link; with any extra box (pallu, border, blouse) it is the
      // same { box: link } object the other garments send.
      const extras = ['pallu', 'border', 'blouse'].filter((id) => garmentUploads[id]);
      if (extras.length) {
        const obj = { saree: garmentUploads.saree.url };
        extras.forEach((id) => { obj[id] = garmentUploads[id].url; });
        garmentPayload = JSON.stringify(obj);
      } else {
        garmentPayload = garmentUploads.saree.url;
      }
    } else {
      const payloadObj = {};
      activeSlots.forEach(s => {
        if (garmentUploads[s.id]) payloadObj[s.id] = garmentUploads[s.id].url;
      });
      garmentPayload = JSON.stringify(payloadObj);
    }

    try {
      const res = await fetch(`${API_URL}/api/tryon/catalog/generate`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('vendor_token')}`
        },
        body: JSON.stringify({ garment_image_url: garmentPayload, category, dupatta_style_url: selectedDupattaStyle })
      });
      
      if (res.status === 401) return sendToLogin();
      const data = await res.json().catch(() => ({}));
      if (data.code === 'TRYON_PAUSED') throw Object.assign(new Error(data.error), { isUserFacing: true });
      if (!res.ok || data.error || !data.result_image_url) throw new Error(data.error || `generate ${res.status}`);

      setResultImage(data.result_image_url);
      setGenerationId(data.generation_id);
      setStep(2); // Move to Preview Step
    } catch (err) {
      // Detail to the console; the server's wording (or a parser error) is not for this screen.
      console.error('[VendorUpload] generate failed', err);
      setError(err.isUserFacing ? err.message : "The model photo didn't come out this time. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/tryon/catalog/save`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('vendor_token')}`
        },
        body: JSON.stringify({
          generation_id: generationId,
          title,
          sku,
          description,
          category
        })
      });
      
      if (res.status === 401) return sendToLogin();
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) throw new Error(data.error || `save ${res.status}`);

      // Successfully saved! Redirect to catalog
      navigate('/vendor/catalog');
    } catch (err) {
      console.error('[VendorUpload] save failed', err);
      setError("It didn't save just now. Please try again.");
      setLoading(false);
    }
  };

  const handleDiscard = async () => {
    setLoading(true);
    if (generationId) {
      try {
        await fetch(`${API_URL}/api/tryon/catalog/discard`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('vendor_token')}`
          },
          body: JSON.stringify({ generation_id: generationId })
        });
      } catch (err) {
        console.error('Failed to discard asset:', err);
      }
    }
    setResultImage(null);
    setGenerationId(null);
    setStep(1);
    setLoading(false);
  };

  const activeSlots = CATEGORY_SLOTS[category] || [];
  const DUPATTA_OPTIONS = [
    { url: null, name: 'As in the photos', note: 'No set drape' },
    { url: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/lehanga_duppatta1.jpg', name: 'Single shoulder', note: 'Swept across the front' },
    { url: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/lehangaduppatta2.jpg', name: 'Front pleat', note: 'Falls over one arm' },
  ];
  const ready = !!title.trim() && !!category && !activeSlots.some(s => s.required && !garmentUploads[s.id]);
  const hint = !title.trim() ? 'Give the product a name to start.'
    : !activeSlots.length ? 'Choose the outfit type.'
    : !ready ? 'Add the garment photos to start.' : 'Ready when you are.';

  const renderSlot = (slot) => {
    const slotData = garmentUploads[slot.id];
    const isUploading = isUploadingSlot === slot.id;
    const isDragging = draggingSlot === slot.id;
    return (
      <div key={slot.id} className="flex flex-col gap-1.5">
        <div
          onDragOver={(e) => handleDragOver(e, slot.id)} onDragLeave={handleDragLeave} onDrop={(e) => handleDrop(e, slot.id)}
          className={`relative aspect-[4/5] rounded-lg overflow-hidden transition-colors ${slotData ? 'bg-soft' : `border border-dashed ${isDragging ? 'border-ink bg-white' : 'border-[#cdbfae] bg-paper hover:border-ink'}`}`}
        >
          <input id={`file-${slot.id}`} type="file" accept="image/*" onChange={(e) => handleGarmentSlotChange(slot.id, e)} className="hidden" />
          <input id={`camera-${slot.id}`} type="file" accept="image/*" capture="environment" onChange={(e) => handleGarmentSlotChange(slot.id, e)} className="hidden" />
          {isUploading ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted text-[12px]">
              <span className="size-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />Uploading
            </div>
          ) : slotData ? (
            <>
              <img src={thumb(slotData.url, 320)} alt={slot.label} className="w-full h-full object-cover" />
              <button type="button" onClick={() => handleRemoveGarmentSlot(slot.id)} aria-label={`Remove ${slot.label}`}
                className="absolute top-1.5 right-1.5 size-7 grid place-items-center rounded-full bg-white/95 text-ink shadow-sm"><X className="w-3.5 h-3.5" /></button>
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-muted">
              <label htmlFor={`file-${slot.id}`} className="flex flex-col items-center gap-1 cursor-pointer hover:text-ink">
                <Upload className="w-4 h-4" /><span className="text-[12px]">Upload</span>
              </label>
              {isTouch && (
                <label htmlFor={`camera-${slot.id}`} className="flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[12px] text-ink cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />Camera
                </label>
              )}
            </div>
          )}
        </div>
        <span className="text-[12px] text-ink">{slot.label.replace(' View', '')}{!slot.required && <span className="text-muted"> · optional</span>}</span>
      </div>
    );
  };

  const field = 'w-full h-10 rounded-lg border border-line bg-paper px-3 text-[14px] placeholder:text-muted focus:outline-none focus:border-ink';

  return (
    <div className="h-[100dvh] flex flex-col bg-paper font-sans text-ink">
      <AppBar homeTo="/vendor/catalog" links={B2B_LINKS}
        right={<>
          <HowItWorks page="upload" /><BarButton onClick={() => setIsProfileModalOpen(true)}><span className="md:hidden">Profile</span><span className="hidden md:inline">Business profile</span></BarButton>
          <BarButton icon={LogOut} onClick={handleLogout}>Sign out</BarButton>
        </>} />

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto overscroll-y-contain md:overflow-hidden">
        <aside className="md:w-[400px] shrink-0 bg-white md:border-r border-line md:overflow-y-auto">
          <section className="px-5 py-4 border-b border-line space-y-3">
            <h3 className="text-[13px] font-semibold">Product details</h3>
            <label className="block">
              <span className="block text-[12.5px] text-muted mb-1">Name</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Midnight blue silk saree" className={field} disabled={step === 2} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-[12.5px] text-muted mb-1">SKU <span className="text-muted">· optional</span></span>
                <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SAREE-MB-001" className={field} disabled={step === 2} />
              </label>
              <label className="block">
                <span className="block text-[12.5px] text-muted mb-1">Notes <span className="text-muted">· optional</span></span>
                <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Fabric, work" className={field} disabled={step === 2} />
              </label>
            </div>
          </section>

          <section className="px-5 py-4 border-b border-line">
            <h3 className="text-[13px] font-semibold mb-2.5">Outfit type</h3>
            <div className="flex rounded-lg border border-line overflow-hidden">
              {allowedCategories.map((cat, i) => (
                <button key={cat} type="button" disabled={step === 2}
                  onClick={() => { setCategory(cat); setGarmentUploads({}); setSelectedDupattaStyle(null); }}
                  className={`flex-1 py-2 text-[12.5px] ${i ? 'border-l border-line' : ''} ${category === cat ? 'bg-ink text-white' : 'text-muted hover:text-ink hover:bg-paper'}`}>
                  {categoryLabel(cat)}
                </button>
              ))}
            </div>
          </section>

          {category && (
            <section className="px-5 py-4 border-b border-line">
              <h3 className="text-[13px] font-semibold mb-2.5">Garment photos</h3>
              <div className={`grid gap-2.5 ${activeSlots.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>{activeSlots.map(renderSlot)}</div>
              <p className="text-[12px] text-muted mt-2.5 leading-relaxed">
                {category === 'SAREE' ? 'A flat-lay or mannequin photo of the whole saree. Close-ups of the pallu, the border and the blouse are optional.' : 'Flat-lay or mannequin photos of the stitched garment, one part in each box.'}
              </p>
              <button type="button" ref={guideBtn} onClick={openGuide} data-photo-guide-link className="relative tap-target mt-1.5 text-[12.5px] font-medium text-accent hover:underline underline-offset-2">How to photograph</button>
            </section>
          )}

          {category === 'LEHANGA' && (
            <section className="px-5 py-4">
              <h3 className="text-[13px] font-semibold mb-2.5">Dupatta style</h3>
              <div className="rounded-lg border border-line overflow-hidden" role="radiogroup" aria-label="Dupatta style">
                {DUPATTA_OPTIONS.map((opt, i) => {
                  const on = selectedDupattaStyle === opt.url;
                  return (
                    <button key={opt.name} type="button" role="radio" aria-checked={on} onClick={() => setSelectedDupattaStyle(opt.url)} disabled={step === 2}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i ? 'border-t border-line' : ''} ${on ? 'bg-paper' : 'hover:bg-paper'}`}>
                      <span className={`size-4 shrink-0 rounded-full ${on ? 'border-[5px] border-ink' : 'border-[1.5px] border-[#b9ab99]'}`} />
                      <span className="flex-1"><span className="block text-[13px] font-medium">{opt.name}</span><span className="block text-[12px] text-muted">{opt.note}</span></span>
                      {opt.url && <img src={opt.url} alt="" className="w-9 h-12 object-cover rounded" />}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </aside>

        <main className="flex-1 min-w-0 min-h-[480px] md:min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 flex items-center justify-center p-4 md:p-6">
            <div className="relative h-full max-h-[70vh] md:max-h-none aspect-[3/4] max-w-full rounded-lg overflow-hidden bg-[#ece4d8] grid place-items-center">
              {resultImage ? (
                <img src={resultImage} alt="Model photo of the product" className="w-full h-full object-cover" />
              ) : loading ? (
                <div className="flex flex-col items-center gap-3 text-[13px] text-ink">
                  <span className="size-7 border-2 border-ink border-t-transparent rounded-full animate-spin" />
                  Making the model photo, about 30 seconds
                </div>
              ) : (
                <p className="text-[13px] text-muted px-8 text-center">The model photo of your product appears here.</p>
              )}
              {resultImage && <span className="absolute left-3 bottom-3 rounded bg-white/90 px-2 py-1 text-[12px]">{title || categoryLabel(category)}</span>}
            </div>
          </div>
          <div className="sticky bottom-0 shrink-0 bg-white border-t border-line px-4 md:px-6 py-3">
            {error && <p role="alert" className="text-[13px] text-accent-dark mb-2">{error}</p>}
            <div className="flex flex-wrap items-center gap-2.5">
              {step === 2 ? (
                <>
                  <button type="button" onClick={handleSaveToCatalog} disabled={loading} className="h-11 px-5 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:opacity-60 flex items-center gap-2">
                    <Check className="w-4 h-4" />{loading ? 'Saving' : 'Save to catalog'}
                  </button>
                  <button type="button" onClick={handleDiscard} disabled={loading} className="h-11 px-5 rounded-lg border border-ink text-[14px] font-medium hover:bg-paper disabled:opacity-50">Discard and try again</button>
                  <span className="text-[12.5px] text-muted sm:ml-auto">Saved products open in the catalog for fittings.</span>
                </>
              ) : (
                <>
                  <button type="button" onClick={handleGenerate} disabled={loading || !ready}
                    className="h-11 px-6 w-full sm:w-auto rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:bg-[#d9cfc2] disabled:cursor-default">
                    {loading ? 'Making the photo' : 'Make model photo'}
                  </button>
                  <span className="text-[12.5px] text-muted sm:ml-auto">{loading ? 'You can keep this page open while it works.' : hint}</span>
                </>
              )}
            </div>
          </div>
        </main>
      </div>

      <PhotoGuide open={guideOpen} onClose={closeGuide} category={category || 'SAREE'} origin={guideOrigin} />
      <VendorProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
    </div>
  );
};

export default VendorUpload;
