import { useState, useEffect, useRef } from 'react';
import { thumb } from '../../utils/thumb';
import { API_URL } from '../../config';
import { Upload, Check, RefreshCw, X, Camera, Eye } from 'lucide-react';
import { newClientRequestId, recoverGeneration, userFacingMessage, userFacingError } from '../../utils/generationRecovery';
import { toUploadableJpeg, uploadSelfie, smallPreview } from '../../utils/imageUpload';

// Stop holding a socket the network has given up on; the result is then collected by polling.
const GENERATION_REQUEST_TIMEOUT_MS = 120000;

import { useNavigate } from 'react-router-dom';
import SafeLottie, { LOTTIE_GENERATING } from '../../components/ui/SafeLottie';
import { ResultReveal, Lightbox } from '../../components/ui/motionKit';
import VendorLimitModal from '../../components/VendorLimitModal';
import VendorUpgradeModal from '../../components/VendorUpgradeModal';
import SampleWorkspaceModal from '../../components/SampleWorkspaceModal';
import { motion } from 'framer-motion';
import { getVendorToken, clearVendorSession, isGuestMode as readGuestMode, clearGuestMode, getGuestDeviceId } from '../../utils/auth';
import { categoryLabel } from '../../utils/categories';
import { keepGuestLook, takeGuestLook } from '../../utils/pendingLook';
import AppBar, { BarButton, LogOut } from '../../components/ui/AppBar';
import Dialog from '../../components/ui/Dialog';
import { useIsTouchDevice } from '../../utils/device';
import HowItWorks from '../../components/ui/HowItWorks';
import PhotoGuide from '../../components/PhotoGuide';

/**
 * Every asset here used to point at http://localhost:3845 -- the local asset server of the
 * design tool this screen was imported from. It exists on the designer's machine and nowhere
 * else, so for every real visitor these images simply failed: the header's search and bag
 * buttons were empty, the selected model had no tick, and the Generate button lost its icon.
 * The onError handlers hid the failures, which is why nobody saw a broken image.
 *
 * Icons are now lucide components (already used across this page); pictures are real hosted
 * images. Literal strings rather than the FALLBACK_* constants below: those are declared
 * further down, and a const cannot be read before its declaration.
 */

// Step 1 assets (catalogue thumbnails -- the same images their fallbacks already used)

// Models -- the first two real saree default models, which DEFAULT_MODELS_BY_CATEGORY uses.
// Only reached as fallbacks, but one of them is the human image a generation falls back to,
// so it has to be a real picture of a person.
const imgModelClassicStudio = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/41.jpeg";
const imgModelHeritageCourt = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/42.jpeg";

// Shown in the preview when no model image is available.
const imgSilhouetteIcon = imgModelClassicStudio;

// A draped saree result, for the two places that showed a localhost one.


// Samples moved to SampleWorkspaceModal.jsx

// Fallbacks for Unsplash
const FALLBACK_SAREE_ICON = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=120&h=120&q=80";

// 20 Dec 2026: eight real-looking women per outfit type -- different ages (20s to 50s), body types
// (petite to plus-size), skin tones (fair to deep) and hair -- the SAME eight across every outfit,
// so a shop can keep one model through its catalogue. Made in the original studio, pose and
// framing (tested: 10/10 on the result check). The old four per type stay in storage.
const MODEL_V2 = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/v2/";
// Ordered by the size each woman wears, so the picker reads as a tailor's tape from XS to XXL.
const MODEL_NAMES = ["meera", "priya", "ananya", "kavya", "farah", "lakshmi", "asha", "radha"];
const MODEL_INFO = {
  meera:   { size: 'XS',  about: 'Early 20s. Petite, about five feet.' },
  priya:   { size: 'S',   about: 'Late 20s. Tall and slim, deep skin.' },
  ananya:  { size: 'S',   about: '30s. Slim, short straight hair.' },
  kavya:   { size: 'M',   about: 'Mid 20s. Average build, medium-brown skin.' },
  farah:   { size: 'M',   about: '30s. Average build, long wavy hair.' },
  lakshmi: { size: 'L',   about: '50s. Grey hair, soft build.' },
  asha:    { size: 'XL',  about: '30s. Curvy, with a defined waist.' },
  radha:   { size: 'XXL', about: '40s. Plus-size, long braid.' },
};
const name = (n) => n.charAt(0).toUpperCase() + n.slice(1);
const info = (n) => ({ name: name(n), ...MODEL_INFO[n] });
const DEFAULT_MODELS_BY_CATEGORY = {
  "SAREE": MODEL_NAMES.map((n) => ({ ...info(n), img: `${MODEL_V2}saree/${n}.jpg` })),
  "LEHANGA": MODEL_NAMES.map((n) => ({ ...info(n), img: `${MODEL_V2}lehenga/${n}.jpg`, images: { default: `${MODEL_V2}lehenga/${n}.jpg`, style_1: `${MODEL_V2}lehenga/${n}-dupatta.jpg`, style_2: `${MODEL_V2}lehenga/${n}.jpg` } })),
  "ANARKALI": MODEL_NAMES.map((n) => ({ ...info(n), img: `${MODEL_V2}anarkali/${n}.jpg` })),
  "KURTHI": MODEL_NAMES.map((n) => ({ ...info(n), img: `${MODEL_V2}kurti/${n}.jpg` })),
  "SHARARA": MODEL_NAMES.map((n) => ({ ...info(n), img: `${MODEL_V2}sharara/${n}.jpg` })),
};

export default function TryonWorkspace() {
  const navigate = useNavigate();
  const isTouch = useIsTouchDevice();
  const getHeaders = () => {
    const token = getVendorToken();
    return {
      'Content-Type': 'application/json',
      'Authorization': token ? `Bearer ${token}` : ''
    };
  };

  const getUploadHeaders = () => {
    const token = getVendorToken();
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  };

  // A working login wins over a leftover guest flag, so a vendor is never shown the guest
  // workspace (the demo gallery, the guest limit) just because the flag was never cleared.
  const isGuestMode = !getVendorToken() && readGuestMode();

  const handleLogout = () => {
    if (isGuestMode) {
      clearGuestMode();
      navigate('/');
    } else {
      clearVendorSession();
      navigate('/login');
    }
  };


  // Workspace configuration states
  const [category, setCategory] = useState("SAREE");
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

  // Selection references for BOTH flows
  const [garmentUploads, setGarmentUploads] = useState({}); // multi-slot state for with_garment
  const [selectedDupattaStyle, setSelectedDupattaStyle] = useState(null);
  const [currentGenerationId, setCurrentGenerationId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const [selectedModel, setSelectedModel] = useState(null); // model selection
  const tapeRef = useRef(null);
  // Is there more of the left panel below what is in view? Drives the fade at its foot.
  const panelRef = useRef(null);
  const [panelMore, setPanelMore] = useState(false);
  const readPanel = () => {
    const el = panelRef.current;
    if (!el) return;
    const more = el.scrollHeight - el.scrollTop - el.clientHeight > 4;
    setPanelMore((v) => (v === more ? v : more));
  };
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    // The box itself (window resizes) and its content (outfit type, photos, lehenga options).
    const ro = new ResizeObserver(() => readPanel());
    ro.observe(el);
    [...el.children].forEach((c) => ro.observe(c));
    window.addEventListener('resize', readPanel); // a second signal, should the observer be late
    return () => { ro.disconnect(); window.removeEventListener('resize', readPanel); };
  }, []);
  // Sections come and go with the outfit type (the lehenga's dupatta choice), so look again after.
  useEffect(() => {
    // A timer, not the next frame: frames pause in a background tab, timers still run.
    const id = setTimeout(readPanel, 60);
    return () => clearTimeout(id);
  }, [category]);
  // Which part of the tape is in view, as fractions of its full width: drives the size ruler's
  // window and the edge fades that say there is more to either side.
  const [tapeView, setTapeView] = useState({ start: 0, end: 1 });
  const readTape = () => {
    const t = tapeRef.current;
    if (!t || !t.scrollWidth) return;
    const start = t.scrollLeft / t.scrollWidth, end = (t.scrollLeft + t.clientWidth) / t.scrollWidth;
    setTapeView((v) => (Math.abs(v.start - start) < 0.004 && Math.abs(v.end - end) < 0.004 ? v : { start, end }));
  };
  useEffect(() => {
    const t = tapeRef.current;
    if (!t || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => readTape());
    ro.observe(t);
    return () => ro.disconnect();
  }, []);
  // Slide the tape (not the page) so the picked woman sits in the middle -- also after a new
  // outfit type, when the first one is picked again.
  useEffect(() => {
    const tape = tapeRef.current;
    const on = tape?.querySelector('[aria-checked="true"]');
    if (!on) return;
    const left = Math.min(Math.max(on.offsetLeft - (tape.clientWidth - on.offsetWidth) / 2, 0), tape.scrollWidth - tape.clientWidth);
    tape.scrollTo({ left, behavior: 'smooth' });
    // Smooth scrolling is skipped by some browsers (a background tab, battery saver); land there anyway.
    const t = setTimeout(() => { if (Math.abs(tape.scrollLeft - left) > 2) tape.scrollLeft = left; }, 500);
    return () => clearTimeout(t);
  }, [selectedModel, category]);

  // Dynamic Data
  const [defaultModels, setDefaultModels] = useState([]);
  const [resultImageUrl, setResultImageUrl] = useState(null);
  const [zoomOpen, setZoomOpen] = useState(false); // the finished picture, full size
  const zoomBtn = useRef(null);
  const closeZoom = () => { setZoomOpen(false); zoomBtn.current?.focus({ preventScroll: true }); };
  const [showGuestSaveModal, setShowGuestSaveModal] = useState(false);

  // Try-on generation state ('initial', 'generating', 'generated')
  const [tryonState, setTryonState] = useState('initial');
  const [progress, setProgress] = useState(0);

  const [showLimitModal, setShowLimitModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showSampleModal, setShowSampleModal] = useState(false);
  const [restoredNote, setRestoredNote] = useState(null);
  const [genError, setGenError] = useState('');
  const [saveError, setSaveError] = useState('');

  // A look made as a guest, kept while they created an account: show it and save it to the new
  // library, instead of the empty workspace they used to come back to.
  useEffect(() => {
    if (isGuestMode || !getVendorToken()) return;
    const look = takeGuestLook();
    if (!look) return;
    setResultImageUrl(look.resultImageUrl);
    if (look.category) setCategory(look.category);
    setTryonState('generated');
    fetch(`${API_URL}/api/tryon/save-to-library`, { method: 'POST', headers: getHeaders(), body: JSON.stringify({ generationId: look.generationId }) })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        setIsSaved(true);
        setRestoredNote('The look you made as a guest is saved to your gallery.');
      })
      .catch(() => {
        setCurrentGenerationId(look.generationId);
        setRestoredNote('Here is the look you made as a guest. Press Save to gallery to keep it.');
      });
    // Runs once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const previewRef = useRef(null);
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);
  // A picked file that is not a readable picture (a PDF, a renamed file, a HEIC outside Safari).
  const [uploadError, setUploadError] = useState('');


  // Fetch dynamic data (Default Models based on category)
  useEffect(() => {
    const localModels = DEFAULT_MODELS_BY_CATEGORY[category] || DEFAULT_MODELS_BY_CATEGORY["SAREE"];
    setDefaultModels(localModels);
    if (localModels.length > 0) {
      setSelectedModel(localModels[0].name);
    }
  }, [category]);

  const getUploadSlots = (cat) => {
    if (cat === "SAREE") {
      return [
        { id: 'saree', label: 'Saree', required: true },
        { id: 'pallu', label: 'Pallu', required: false },
        { id: 'border', label: 'Border', required: false },
        { id: 'blouse', label: 'Blouse', required: false }
      ];
    }
    return [
      { id: 'full', label: 'Full', required: true },
      { id: 'top', label: 'Top', required: true },
      { id: 'bottom', label: 'Bottom', required: true }
    ];
  };

  const activeSlots = getUploadSlots(category);

  const isGarmentUploadValid = () => {
    return activeSlots.every(slot => !slot.required || garmentUploads[slot.id]);
  };

  const handleCategorySelect = (newCategory) => {
    if (newCategory !== category) {
      setCategory(newCategory);
      // Clean up object URLs before clearing state
      setGarmentUploads(prev => {
        Object.values(prev).forEach(slotData => {
          if (slotData?.url?.startsWith('blob:')) {
            URL.revokeObjectURL(slotData.url);
          }
        });
        return {};
      });
      setSelectedDupattaStyle(null);
      setResultImageUrl(null); // Clear previous results to show the new category preview
      setTryonState('initial');
    }
  };

  // Re-encoded the moment it is picked, so a file that is not a readable picture is refused
  // here, with a reason, instead of turning the Generate button on and failing after a credit.
  const acceptGarmentFile = async (slotId, file) => {
    let prepared;
    try {
      prepared = await toUploadableJpeg(file);
    } catch (err) {
      setUploadError(userFacingMessage(err));
      return;
    }
    setUploadError('');
    const url = URL.createObjectURL(await smallPreview(prepared)); // the box shows a small copy; `prepared` is what is sent
    setGarmentUploads(prev => {
      // Revoke the old object URL if one exists to prevent memory leaks
      if (prev[slotId]?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(prev[slotId].url);
      }
      return { ...prev, [slotId]: { file: prepared, url } };
    });
  };

  const handleGarmentSlotChange = (slotId, e) => {
    if (e.target.files && e.target.files[0]) {
      acceptGarmentFile(slotId, e.target.files[0]);
      // Clear the input value so the same file can be uploaded again if removed
      e.target.value = '';
    }
  };

  const handleGarmentDrop = (slotId, e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      acceptGarmentFile(slotId, e.dataTransfer.files[0]);
    }
  };

  const handleRemoveGarmentSlot = (slotId, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setGarmentUploads(prev => {
      const newState = { ...prev };
      if (newState[slotId]?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(newState[slotId].url);
      }
      delete newState[slotId];
      return newState;
    });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };


  const startGeneration = async () => {
    if (!isGarmentUploadValid() || !selectedModel) return;
    // Opened as a vendor, but the login has run out since. Without this the request would go
    // out with no login and be charged to the free guest allowance -- the same silent
    // downgrade the server no longer does.
    if (!isGuestMode && !getVendorToken()) {
      navigate('/login', { state: { returnTo: '/workspace' } });
      return;
    }
    setGenError(''); setTryonState('generating');
    setIsSaved(false);
    setProgress(0);
    const interval = setInterval(() => {
      setProgress((prev) => {
        const next = prev + Math.floor(Math.random() * 8) + 2;
        const bounded = next > 95 ? 95 : next;
        return bounded;
      });
    }, 300);
    // On a phone the preview sits above all the controls, so the progress and the result
    // would otherwise arrive off-screen.
    if (window.matchMedia('(max-width: 767px)').matches) {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    try {
      const garment_urls = {};
      for (const slot of activeSlots) {
        const slotData = garmentUploads[slot.id];
        if (slotData && slotData.file) {
          // uploadSelfie checks the reply. A refused upload used to leave the slot undefined,
          // and the try-on still went out -- charged -- with no garment in it.
          const uploaded = await uploadSelfie({ apiUrl: API_URL, file: slotData.file, folder: 'garments', headers: getUploadHeaders() });
          if (uploaded.unauthorized) {
            clearInterval(interval); setTryonState('initial');
            clearVendorSession();
            navigate('/login', { state: { returnTo: '/workspace' } });
            return;
          }
          garment_urls[slot.id] = uploaded.url;
        } else if (slotData && slotData.url) {
          garment_urls[slot.id] = slotData.url;
        }
      }
      const garment_image_url = JSON.stringify(garment_urls);
      const sm = defaultModels.find(m => m.name === selectedModel);
      let human_image_url = sm ? sm.img : imgModelClassicStudio;

      // Smart Model Switch Logic for Lehenga Dupatta Styles
      if (category === 'LEHANGA' && sm && sm.images) {
        if (selectedDupattaStyle === 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/lehanga_duppatta1.jpg') {
          human_image_url = sm.images.style_1 || human_image_url;
        } else if (selectedDupattaStyle === 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/lehangaduppatta2.jpg') {
          human_image_url = sm.images.style_2 || human_image_url;
        } else {
          human_image_url = sm.images.default || human_image_url;
        }
      }

      // Named before it is sent, so a result whose reply is lost can still be collected.
      const clientRequestId = newClientRequestId();
      let genRes = null;
      let genData = {};
      let transportFailure = null;
      try {
        genRes = await fetch(`${API_URL}/api/tryon/generate`, {
          method: 'POST', headers: getHeaders(),
          body: JSON.stringify({
            mode: 'with_garment', garment_image_url, human_image_url, category, target_folder: 'vendor-drapes', dupatta_style_url: selectedDupattaStyle,
            client_request_id: clientRequestId,
            // Guests are counted per device on the server; a logged-in vendor is charged to their account.
            ...(getVendorToken() ? {} : { guest_device_id: getGuestDeviceId() })
          }),
          signal: AbortSignal.timeout(GENERATION_REQUEST_TIMEOUT_MS)
        });
        // Not .catch(() => ({})): a body that will not parse is a truncated reply, which must
        // trigger recovery below.
        genData = await genRes.json();
      } catch (err) {
        transportFailure = err;
      }

      // Refusals are decided before any row exists, so they are settled here, never polled for.
      if (genRes && !transportFailure && !genRes.ok) {
        if (genRes.status === 401 && genData.error === 'GUEST_LIMIT_REACHED') {
          clearInterval(interval); setTryonState('initial'); setShowLimitModal(true); return;
        }
        if (genRes.status === 403 && genData.error === 'INSUFFICIENT_CREDITS') {
          clearInterval(interval); setTryonState('initial'); setShowUpgradeModal(true); return;
        }
        if (genRes.status === 401) {
          // The login ran out. Log in again and come straight back to the workspace.
          clearInterval(interval); setTryonState('initial');
          clearVendorSession();
          navigate('/login', { state: { returnTo: '/workspace' } });
          return;
        }
      }

      // The try-on service is paused (its image provider refused for billing or quota): say so
      // plainly instead of waiting for a picture that will not come.
      if (genRes && !transportFailure && genData?.code === 'TRYON_PAUSED') throw userFacingError(genData.error);
      let finalUrl = genData?.result_image_url || null;
      let generationId = genData?.generation_id || null;
      if (!finalUrl) {
        // The connection died or the reply had no image. The server is very likely still
        // finishing a picture that is already paid for, so wait for it.
        const recovered = await recoverGeneration({
          apiUrl: API_URL, clientRequestId, headers: getHeaders(), isCancelled: () => !isMountedRef.current
        });
        if (recovered?.status === 'COMPLETED') {
          finalUrl = recovered.result_image_url;
          generationId = recovered.generation_id;
        } else if (transportFailure) {
          throw userFacingError('The connection dropped and the try-on could not be recovered. Please try again.');
        } else {
          // Detail to the console, never to the person.
          throw new Error(`generation failed: ${genRes?.status} ${JSON.stringify(genData)} ${recovered?.status || ''}`);
        }
      }
      if (!isMountedRef.current) return;

      clearInterval(interval);
      setProgress(100);
      setResultImageUrl(finalUrl);
      if (generationId) setCurrentGenerationId(generationId);
      setTimeout(() => setTryonState('generated'), 400);

    } catch (err) {
      console.error('[Workspace]', err);
      clearInterval(interval);
      setTryonState('initial');
      setGenError(userFacingMessage(err));
    }
  };

  // 1. AUTH GATE / SIGNUP SCREEN (REMOVED - HANDLED BY ROUTER)

  // 3. MAIN ATELIER / WORKSPACE FLOW
  const DUPATTA_OPTIONS = [
    { url: null, name: 'As in the photos', note: 'No set drape' },
    { url: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/lehanga_duppatta1.jpg', name: 'Single shoulder', note: 'Swept across the front' },
    { url: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/lehangaduppatta2.jpg', name: 'Front pleat', note: 'Falls over one arm' },
  ];
  const models = defaultModels.length > 0 ? defaultModels : [
    { name: 'Classic Studio', img: imgModelClassicStudio },
    { name: 'Heritage Court', img: imgModelHeritageCourt },
  ];
  const canGenerate = tryonState !== 'generating' && isGarmentUploadValid() && !!selectedModel;
  const stageImage = tryonState === 'generated'
    ? (resultImageUrl || defaultModels.find(m => m.name === selectedModel)?.img)
    : (defaultModels.find(m => m.name === selectedModel)?.img || imgSilhouetteIcon);
  const missingHint = !isGarmentUploadValid()
    ? 'Add the garment photos to start.'
    : !selectedModel ? 'Choose a model to start.' : '';

  const handleSave = async () => {
    setSaveError('');
    if (isGuestMode) { setShowGuestSaveModal(true); return; }
    if (!currentGenerationId) return;
    setIsSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/tryon/save-to-library`, {
        method: 'POST', headers: getHeaders(), body: JSON.stringify({ generationId: currentGenerationId })
      });
      if (!res.ok) throw new Error(`save failed: ${res.status}`);
      setCurrentGenerationId(null);
      setIsSaved(true);
    } catch (err) {
      console.error(err);
      setSaveError('That look could not be saved. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const renderSlot = (slot) => {
    const slotData = garmentUploads[slot.id];
    return (
      <div key={slot.id} className="flex flex-col gap-1.5">
        <div
          onDrop={(e) => handleGarmentDrop(slot.id, e)}
          onDragOver={handleDragOver}
          className={`relative aspect-[4/5] rounded-lg overflow-hidden ${slotData ? 'bg-soft' : 'border border-dashed border-[#cdbfae] bg-paper hover:border-ink'} transition-colors`}
        >
          <input id={`file-${slot.id}`} type="file" accept="image/*" onChange={(e) => handleGarmentSlotChange(slot.id, e)} className="hidden" />
          <input id={`camera-${slot.id}`} type="file" accept="image/*" capture="environment" onChange={(e) => handleGarmentSlotChange(slot.id, e)} className="hidden" />
          {slotData ? (
            <>
              <img src={slotData.url} alt={slot.label} className="w-full h-full object-cover" />
              <button type="button" onClick={(e) => handleRemoveGarmentSlot(slot.id, e)} aria-label={`Remove ${slot.label}`}
                className="absolute top-1.5 right-1.5 size-7 grid place-items-center rounded-full bg-white/95 text-ink shadow-sm hover:bg-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-muted">
              <label htmlFor={`file-${slot.id}`} className="flex flex-col items-center gap-1 cursor-pointer hover:text-ink">
                <Upload className="w-4 h-4" />
                <span className="text-[12px]">Upload</span>
              </label>
              {isTouch && (
                <label htmlFor={`camera-${slot.id}`} className="flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[12px] text-ink cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />Camera
                </label>
              )}
            </div>
          )}
        </div>
        <span className="text-[12px] text-ink">{slot.label}{!slot.required && <span className="text-muted"> · optional</span>}</span>
      </div>
    );
  };

  const actionPanel = (
    <div className="bg-white border-t border-line px-5 py-4">
      {restoredNote && tryonState === 'generated' && <p className="text-[13px] text-ink mb-2">{restoredNote}</p>}
      {(genError || saveError) && <p role="alert" className="text-[13px] text-accent-dark mb-2">{genError || saveError}</p>}
      {tryonState === 'generated' ? (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={handleSave}
            disabled={isSaving || isSaved || !currentGenerationId || !resultImageUrl || resultImageUrl === FALLBACK_SAREE_ICON}
            className="h-12 w-full rounded-lg bg-accent text-white text-[15px] font-medium hover:bg-accent-dark disabled:opacity-60 disabled:cursor-default flex items-center justify-center gap-2">
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {isSaving ? 'Saving' : isSaved ? 'Saved to gallery' : 'Save to gallery'}
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={startGeneration} disabled={!canGenerate}
              className="h-10 flex-1 rounded-lg border border-line text-[13.5px] font-medium hover:border-ink disabled:opacity-50">Generate again</button>
            {isSaved && !isGuestMode && (
              <button type="button" onClick={() => navigate('/gallery')} className="h-10 flex-1 rounded-lg text-[13.5px] font-medium text-accent hover:bg-paper">Open gallery</button>
            )}
          </div>
        </div>
      ) : (
        <>
          <ol className="flex items-center gap-3 mb-3 text-[12px]">
            {[['Outfit', true], ['Photos', isGarmentUploadValid()], ['Model', !!selectedModel]].map(([label, done]) => (
              <li key={label} className={`flex items-center gap-1.5 ${done ? 'text-ink' : 'text-muted'}`}>
                <span className={`size-4 grid place-items-center rounded-full ${done ? 'bg-ink text-white' : 'border border-[#b9ab99]'}`}>{done && <Check className="w-2.5 h-2.5" />}</span>
                {label}
              </li>
            ))}
          </ol>
          <button type="button" onClick={startGeneration} disabled={!canGenerate}
            className="h-12 w-full rounded-lg bg-accent text-white text-[15px] font-medium hover:bg-accent-dark disabled:bg-[#d9cfc2] disabled:cursor-default">
            {tryonState === 'generating' ? 'Generating…' : 'Generate try-on'}
          </button>
          <p className="text-[12px] text-muted mt-2 text-center">
            {tryonState === 'generating' ? 'You can keep this page open while it works.' : missingHint || 'Ready. About 30 seconds.'}
          </p>
        </>
      )}
    </div>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-paper font-sans text-ink antialiased">
      <AppBar
        homeTo="/"
        links={isGuestMode ? [{ to: '/workspace', label: 'Studio' }] : [{ to: '/workspace', label: 'Studio' }, { to: '/gallery', label: 'Gallery' }]}
        right={<>
          <HowItWorks page="studio" />
          {isGuestMode && <span className="hidden sm:inline text-[13px] text-muted">Guest</span>}
          <BarButton icon={LogOut} onClick={handleLogout}>{isGuestMode ? 'Exit guest mode' : 'Sign out'}</BarButton>
        </>}
      />

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto overscroll-y-contain md:overflow-hidden no-scrollbar">
        {/* Settings */}
        <aside className="md:w-[380px] lg:w-[440px] xl:w-[520px] 2xl:w-[640px] shrink-0 bg-white md:border-r border-line md:flex md:flex-col md:min-h-0">
          {/* The panel scrolls with no scroll bar (owner, 20 Dec), so a soft fade at its foot shows
              there is more below; it goes once the end is reached. Tablets and up only: on a phone
              the whole page scrolls. */}
          <div className="relative md:flex-1 md:min-h-0 md:flex md:flex-col">
          <div ref={panelRef} onScroll={readPanel} className="md:flex-1 md:min-h-0 md:overflow-y-auto no-scrollbar">
          <section className="px-5 py-4 border-b border-line">
            <h3 className="text-[13px] font-semibold mb-2.5">Outfit type</h3>
            <div className="grid grid-cols-5 rounded-lg border border-line overflow-hidden">
              {['SAREE', 'LEHANGA', 'ANARKALI', 'KURTHI', 'SHARARA'].map((key, i) => (
                <button key={key} type="button" onClick={() => handleCategorySelect(key)}
                  className={`py-2 text-[12.5px] transition-colors ${i ? 'border-l border-line' : ''} ${category === key ? 'bg-ink text-white' : 'text-muted hover:text-ink hover:bg-paper'}`}>
                  {categoryLabel(key)}
                </button>
              ))}
            </div>
          </section>

          <section className="px-5 py-4 border-b border-line">
            <div className="flex items-baseline justify-between mb-2.5">
              <h3 className="text-[13px] font-semibold">Garment photos</h3>
              <button type="button" onClick={() => setShowSampleModal(true)} className="relative tap-target text-[12.5px] text-accent font-medium hover:underline underline-offset-2">Use sample photos</button>
            </div>
            <div className={`grid gap-2.5 ${activeSlots.length === 3 ? 'grid-cols-3' : activeSlots.length === 4 ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-2'}`}>
              {activeSlots.map(renderSlot)}
            </div>
            <p className="text-[12px] text-muted mt-2.5 leading-relaxed">
              {category === 'SAREE'
                ? 'A flat-lay or mannequin photo of the whole saree. Add close-ups of the pallu and the border for finer detail. Without a blouse photo, the blouse in the saree photo is used.'
                : `Flat-lay or mannequin photos of the stitched ${categoryLabel(category).toLowerCase()}, one part in each box.`}
            </p>
            <button type="button" ref={guideBtn} onClick={openGuide} data-photo-guide-link className="relative tap-target mt-1.5 text-[12.5px] font-medium text-accent hover:underline underline-offset-2">How to photograph</button>
            {uploadError && <p role="alert" className="text-[12.5px] text-accent-dark mt-2">{uploadError}</p>}
          </section>

          {category === 'LEHANGA' && (
            <section className="px-5 py-4 border-b border-line">
              <h3 className="text-[13px] font-semibold mb-2.5">Dupatta style</h3>
              <div className="rounded-lg border border-line overflow-hidden" role="radiogroup" aria-label="Dupatta style">
                {DUPATTA_OPTIONS.map((opt, i) => {
                  const on = selectedDupattaStyle === opt.url;
                  return (
                    <button key={opt.name} type="button" role="radio" aria-checked={on} onClick={() => setSelectedDupattaStyle(opt.url)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${i ? 'border-t border-line' : ''} ${on ? 'bg-paper' : 'hover:bg-paper'}`}>
                      <span className={`size-4 shrink-0 rounded-full ${on ? 'border-[5px] border-ink' : 'border-[1.5px] border-[#b9ab99]'}`} />
                      <span className="flex-1">
                        <span className="block text-[13px] font-medium">{opt.name}</span>
                        <span className="block text-[12px] text-muted">{opt.note}</span>
                      </span>
                      {opt.url && <img src={opt.url} alt="" className="w-9 h-12 object-cover rounded" />}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="py-4 md:pb-6">
            <div className="px-5 flex items-baseline justify-between gap-3 mb-2">
              <h3 className="text-[13px] font-semibold">Model</h3>
              {models.some((m) => m.size) && (
                <span className="text-[12px] text-muted">{models.length} women, sizes {models[0].size} to {models[models.length - 1].size}</span>
              )}
            </div>
            {/* The size ruler: every size at a glance, the part of the tape in view boxed, the picked
                size dark. Tapping a size jumps to the first woman who wears it. */}
            {models.some((m) => m.size) && (() => {
              const picked = models.find((m) => m.name === selectedModel)?.size;
              const sizes = [...new Set(models.map((m) => m.size))];
              const at = (size) => {
                const idx = models.map((m, i) => (m.size === size ? i : -1)).filter((i) => i >= 0);
                return ((idx[0] + idx[idx.length - 1]) / 2 + 0.5) / models.length;
              };
              return (
                <div className="mx-5 mb-2.5 relative h-8" aria-label="Sizes">
                  <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px bg-line" />
                  <span aria-hidden="true" className="absolute top-0.5 bottom-0.5 rounded-md border border-ink/25 bg-ink/[.04] transition-[left,width] duration-200"
                    style={{ left: `${tapeView.start * 100}%`, width: `${(tapeView.end - tapeView.start) * 100}%` }} />
                  {sizes.map((size) => {
                    const on = size === picked;
                    return (
                      <button key={size} type="button" tabIndex={-1}
                        onClick={() => { const m = models.find((x) => x.size === size); if (m) { setSelectedModel(m.name); setResultImageUrl(null); setTryonState('initial'); } }}
                        className={`tap-target absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-6 min-w-7 px-1.5 rounded-full text-[11.5px] font-semibold transition-colors ${on ? 'bg-ink text-white' : 'bg-white text-muted hover:text-ink'}`}
                        style={{ left: `${at(size) * 100}%` }} aria-label={`Size ${size}`}>
                        {size}
                      </button>
                    );
                  })}
                </div>
              );
            })()}
            {/* A tailor's tape: the women stand above the size each one wears, XS to XXL. It scrolls
                sideways (the sidebar is too narrow for eight) and the picked one slides to the middle. */}
            <div className="relative">
            <div ref={tapeRef} onScroll={readTape} className="relative flex gap-[3px] overflow-x-auto no-scrollbar snap-x snap-mandatory px-5 scroll-px-5" role="radiogroup" aria-label="Model"
              onKeyDown={(e) => {
                // A choice group moves with the arrow keys: pick the next or previous woman and follow her.
                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!step || !models.length) return;
                e.preventDefault();
                const i = models.findIndex((m) => m.name === selectedModel);
                const next = models[(i + step + models.length) % models.length];
                setSelectedModel(next.name); setResultImageUrl(null); setTryonState('initial');
                requestAnimationFrame(() => tapeRef.current?.querySelector(`[data-model="${next.name}"]`)?.focus({ preventScroll: true }));
              }}>
              {models.map((model) => {
                const on = selectedModel === model.name;
                return (
                  <button key={model.name} type="button" role="radio" aria-checked={on} data-model={model.name}
                    aria-label={model.size ? `${model.name}, size ${model.size}` : model.name}
                    onClick={() => { setSelectedModel(model.name); setResultImageUrl(null); setTryonState('initial'); }}
                    tabIndex={on ? 0 : -1}
                    className="group shrink-0 w-[74px] 2xl:w-auto 2xl:flex-1 2xl:min-w-[64px] snap-start text-center rounded-t-lg outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2">
                    <img src={thumb(model.img, 320)} alt="" onError={(e) => { e.target.style.visibility = 'hidden'; }}
                      className={`block w-full h-[150px] object-cover object-top rounded-t-lg bg-[#e9dfd3] transition-[opacity,filter] duration-200 ${on ? '' : 'opacity-60 saturate-[.8] group-hover:opacity-100 group-hover:saturate-100'}`} />
                    <span className={`tape-tick block pt-2 pb-1.5 ${on ? 'bg-ink text-white tape-tick-on' : 'bg-[#efe7d9] text-ink'}`}>
                      <span className="block font-serif text-[19px] leading-none">{model.size || '\u00a0'}</span>
                      <span className={`block mt-1 text-[11px] leading-tight truncate px-1 ${on ? 'text-[#d8cfc2]' : 'text-muted'}`}>{model.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
              <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-white to-transparent transition-opacity ${tapeView.start > 0.01 ? 'opacity-100' : 'opacity-0'}`} />
              <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent transition-opacity ${tapeView.end < 0.99 ? 'opacity-100' : 'opacity-0'}`} />
            </div>
            {(() => {
              const m = models.find((x) => x.name === selectedModel);
              return m?.about ? (
                <p className="px-5 mt-2.5 text-[12.5px] text-muted"><span className="font-semibold text-ink">{m.name}</span>, size {m.size}. {m.about}</p>
              ) : null;
            })()}
          </section>
          </div>
            <span aria-hidden="true" className={`hidden md:block pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white via-white/70 to-transparent transition-opacity duration-200 ${panelMore ? 'opacity-100' : 'opacity-0'}`} />
          </div>
          <div className="hidden md:block">{actionPanel}</div>
        </aside>

        {/* Picture */}
        <main ref={previewRef} className="flex-1 min-w-0 min-h-[520px] md:min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 flex items-center justify-center p-4 md:p-6">
            <div className="relative h-full max-h-[78vh] md:max-h-none aspect-[3/4] max-w-full rounded-lg overflow-hidden bg-[#ece4d8]">
              {stageImage && tryonState === 'generated' && (
                <ResultReveal src={stageImage} alt="Try-on result" className="w-full h-full object-cover" />
              )}
              {/* The eye: the finished picture full size, to zoom in on the drape (as on the shopper page). */}
              {stageImage && tryonState === 'generated' && (
                <button type="button" ref={zoomBtn} onClick={() => setZoomOpen(true)} aria-label="View full size" title="View full size"
                  className="absolute top-2 right-2 z-10 size-10 rounded-full bg-white/90 grid place-items-center shadow-sm text-ink hover:bg-white">
                  <Eye className="w-5 h-5" />
                </button>
              )}
              {stageImage && tryonState !== 'generated' && (
                <motion.img key={stageImage} src={stageImage} alt="Selected model"
                  initial={{ opacity: 0 }} animate={{ opacity: tryonState === 'generating' ? 0.35 : 1 }} transition={{ duration: 0.4 }}
                  className="w-full h-full object-cover" />
              )}
              {tryonState === 'generating' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <div className="absolute inset-0 bg-white/40" />
                  <SafeLottie src={LOTTIE_GENERATING} size={180} />
                  <div className="relative w-48 h-1 rounded-full bg-white/70 overflow-hidden"><div className="h-full bg-ink transition-all duration-500" style={{ width: `${Math.max(4, progress)}%` }} /></div>
                  <span className="relative text-[13px] text-ink font-medium">Fitting the outfit, about 30 seconds</span>
                </div>
              )}
              {tryonState !== 'generating' && (
                <span className="absolute left-3 bottom-3 rounded bg-white/90 px-2 py-1 text-[12px] text-ink">
                  {tryonState === 'generated' ? `${categoryLabel(category)} on ${selectedModel}` : selectedModel ? selectedModel : 'Choose a model'}
                </span>
              )}
            </div>
          </div>

          <div className="md:hidden sticky bottom-0 z-10">{actionPanel}</div>
        </main>
      </div>

      <Lightbox open={zoomOpen} src={stageImage || ''} alt="The try-on result, full size" zoomable onClose={closeZoom} />
      <PhotoGuide open={guideOpen} onClose={closeGuide} category={category} origin={guideOrigin} />
      <VendorLimitModal isOpen={showLimitModal} onClose={() => setShowLimitModal(false)} userType={isGuestMode ? 'guest' : 'vendor'} />
      <VendorUpgradeModal isOpen={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} />

      <Dialog
        open={showGuestSaveModal}
        onClose={() => setShowGuestSaveModal(false)}
        title="Keep this look"
        footer={<>
          <button type="button" onClick={() => navigate('/shop/demo')} className="h-11 px-4 rounded-lg border border-line text-ink text-[14px] font-medium hover:bg-paper">Browse demo looks</button>
          <button type="button" onClick={() => {
            // Kept in the browser through sign-up, then saved to the new gallery (pendingLook).
            keepGuestLook({ generationId: currentGenerationId, resultImageUrl, category });
            navigate('/login', { state: { isLogin: false, returnTo: '/workspace' } });
          }} className="h-11 px-4 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark">Create free account</button>
        </>}
      >
        <p>Create a free merchant account and this look is saved to your gallery straight away, with a link you can send to customers.</p>
        <button type="button" onClick={() => {
          keepGuestLook({ generationId: currentGenerationId, resultImageUrl, category });
          navigate('/login', { state: { isLogin: true, returnTo: '/workspace' } });
        }} className="mt-3 text-[13.5px] font-medium text-accent hover:underline underline-offset-2">I already have an account, sign in</button>
      </Dialog>
      {/* Sample Materials Modal */}
      <SampleWorkspaceModal
        isOpen={showSampleModal}
        onClose={() => setShowSampleModal(false)}
        category={category}
        garmentUploads={garmentUploads}
        setGarmentUploads={setGarmentUploads}
      />

    </div>
  );
}
