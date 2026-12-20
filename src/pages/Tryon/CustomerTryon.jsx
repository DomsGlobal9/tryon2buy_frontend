import { useState, useEffect, useRef } from 'react';
import { API_URL } from '../../config';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeft, Upload, Lock, Camera, X, RefreshCw, Eye, Palette } from 'lucide-react';
import PoseGuideLink from '../../components/PoseGuide';
import SafeLottie, { LOTTIE_FITTING } from '../../components/ui/SafeLottie';
import { ResultReveal, Lightbox, BottomSheet as LookSheet } from '../../components/ui/motionKit';
import VendorLimitModal from '../../components/VendorLimitModal';
import { saveToHistory, getActiveImage, deactivateActiveImage, subscribeToImageEvents, EVENTS, saveTryonResult, getTryonResultsBySelfie, deleteTryonResult, updateTryonResult, pingSelfieActivity } from '../../utils/imageStore';
import { swipeable } from '../../utils/swipe';
import ImageHistoryDock from '../../components/ImageHistoryDock';
import FloatingImageAnimation from '../../components/FloatingImageAnimation';
import VendorUpgradeModal from '../../components/VendorUpgradeModal';
import { newClientRequestId, recoverGeneration, userFacingMessage, userFacingError } from '../../utils/generationRecovery';
import ErrorScreen, { NETWORK_PROBLEM } from '../../components/ErrorScreen';
import { shrinkPicked, uploadSelfie } from '../../utils/imageUpload';
import { categoryLabel } from '../../utils/categories';
import { thumb } from '../../utils/thumb';
import { getVendorToken, clearVendorSession, isGuestMode, getGuestDeviceId, authProblem } from '../../utils/auth';
import { BrandLoader } from '../../components/RouteLoading';
import { useIsTouchDevice } from '../../utils/device';
import HowItWorks from '../../components/ui/HowItWorks';

// How long to hold the synchronous request open before falling back to polling. Generous
// enough for a normal generation to answer directly, short enough that we stop waiting on a
// socket a proxy has already abandoned. Exceeding it is not an error -- see recoverGeneration.
const GENERATION_REQUEST_TIMEOUT_MS = 120000;


// Display-only — no prompts or raw image logic here.
// The backend resolves everything from prompts.js using these IDs.
/**
 * The backgrounds offered in the Change Background panel.
 *
 * ids are sequential and are what the UI sends as the payload; the FILE behind each one is an
 * implementation detail of storage and deliberately not encoded in the id. The backend owns
 * the prompt and looks it up by this id in prompts.js, so this list and BACKGROUND_PROMPTS
 * must stay in step -- an id here with no match there fails the generation only after the
 * customer has already waited for it.
 */
const BACKGROUND_OPTIONS = [
  { id: 'bg1', name: 'Temple Colonnade', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg1.png' },
  { id: 'bg2', name: 'Banana Leaf Mandap', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg10.png' },
  { id: 'bg3', name: 'Rose Haveli Alcove', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg13.png' },
  { id: 'bg4', name: 'Candlelit Barn Chapel', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg14.png' },
  { id: 'bg5', name: 'Diwali Palace Corridor', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg2.png' },
  { id: 'bg6', name: 'Marigold Haldi Stage', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg15.png' },
  { id: 'bg7', name: 'Mountain Floral Aisle', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg16.png' },
  { id: 'bg8', name: 'Marigold Temple Steps', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg17.png' },
  { id: 'bg9', name: 'Haldi Flower Curtain', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg18.png' },
  { id: 'bg10', name: 'Bougainvillea Courtyard', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg5.jpg' },
  { id: 'bg11', name: 'Starlit Garden Aisle', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg20.png' },
  { id: 'bg12', name: 'Sunflower Terrace Mandap', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg21.png' },
  { id: 'bg13', name: 'Marigold Doorway', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg22.png' },
  { id: 'bg14', name: 'Tuberose Gateway', image: 'https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/bg23.png' }
];

const SHOWCASE_BLOUSES = [
  { id: 'elbow-sleeve', name: 'Elbow Sleeve', image: '/assets/blouse/elbow_sleeve.png' },
  { id: 'full-sleeve', name: 'Full Sleeve', image: '/assets/blouse/full_sleeve.png' },
  { id: 'sleeveless', name: 'Sleeveless', image: '/assets/blouse/sleeve_less.png' }
];

const SHOWCASE_NECKS = [
  { id: 'boat-neck', name: 'Boat Neck', image: '/assets/neck/boat_neck.png' },
  { id: 'round-neck', name: 'Round Neck', image: '/assets/neck/round_neck.png' },
  { id: 'collar-neck', name: 'Collar Neck', image: '/assets/neck/collar_neck.png' }
];

export default function CustomerTryon() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isTouch = useIsTouchDevice();
  const location = useLocation();
  /**
   * True only when a vendor opened this page from their own gallery's preview button.
   *
   * History state does not survive a copied link, a QR code or a new tab, so a shopper can
   * never arrive with it -- which is exactly what makes it safe to decide the logo with.
   */
  const openedByVendor = !!location.state?.fromVendorGallery;
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const activeImageRef = useRef(null);
  const intervalRef = useRef(null);
  const isAnimatingRef = useRef(false);
  // The photo exactly as the file input gave it to us. selectedFile does not stay that
  // object -- saveToHistory broadcasts PHOTO_ADDED and loadStoredImage replaces it 50ms
  // later with the copy read back from IndexedDB, which on iOS can lose its MIME type or
  // its bytes. Uploading this avoids depending on that round trip.
  const freshFileRef = useRef(null);
  // Recovery can outlive the page. Without this, polling would keep calling setState after
  // the user has navigated away.
  const isMountedRef = useRef(true);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const lookBtnRef = useRef(null);
  const closeLook = () => { setLookOpen(false); setTimeout(() => lookBtnRef.current?.focus({ preventScroll: true }), 0); };
  const [floatingAnimation, setFloatingAnimation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sourceGeneration, setSourceGeneration] = useState(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);

  const [tryonState, setTryonState] = useState('initial'); // 'initial', 'generating', 'generated'
  const [progress, setProgress] = useState(0);
  const [resultImageUrl, setResultImageUrl] = useState(null);
  
  const [activeSelfieId, setActiveSelfieId] = useState(null);
  const [carouselResults, setCarouselResults] = useState([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  const [isChangingBackground, setIsChangingBackground] = useState(false);
  const [selectedBg, setSelectedBg] = useState(null);

  const [showcaseBlouse, setShowcaseBlouse] = useState('elbow-sleeve');
  const [showcaseNeck, setShowcaseNeck] = useState('round-neck');
  const [activeTab, setActiveTab] = useState('background');
  const [actionError, setActionError] = useState('');
  const [isModifying, setIsModifying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // A login that has expired is treated as no login -- the server would refuse it anyway.
  const [authToken, setAuthToken] = useState(() => getVendorToken());
  const [showVendorLimitModal, setShowVendorLimitModal] = useState(false);
  const [limitVariant, setLimitVariant] = useState('guest');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  /**
   * @param {'guest_limit' | 'expired'} kind
   *
   * These were one case, shown as "Free Trial Ended -- Login as Vendor" -- including to a
   * vendor whose login had simply run out. An expired login is dropped here, so the next
   * try goes through as a guest if the person chooses to carry on without logging in.
   */
  const handleAuthError = (kind = 'guest_limit') => {
    if (kind === 'expired') {
      clearVendorSession();
      setAuthToken(null);
      setLimitVariant('expired');
    } else {
      // A shopper on a shop's link, not a would-be merchant.
      setLimitVariant('shopper');
    }
    setShowVendorLimitModal(true);
    setTryonState('initial');
  };

  // Guests are counted per device on the server. Sent only when there is no login, because a
  // logged-in vendor is charged to their account instead.
  const guestFields = () => (authToken ? {} : { guest_device_id: getGuestDeviceId() });

  const getHeaders = () => {
    return {
      'Content-Type': 'application/json',
      ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
    };
  };


  useEffect(() => {
    // Check initial auth state
  }, [authToken]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    async function loadStoredImage() {
      const activeRecord = await getActiveImage();
      if (activeRecord) {
        setActiveSelfieId(activeRecord.id);
        setSelectedFile(activeRecord.file);
        setSelectedImage(prev => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return URL.createObjectURL(activeRecord.file);
        });
      } else {
        setActiveSelfieId(null);
        setSelectedFile(null);
        setSelectedImage(prev => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return null;
        });
      }
    }
    loadStoredImage();

    async function loadCarousel() {
      if (activeSelfieId) {
        const results = await getTryonResultsBySelfie(activeSelfieId);
        setCarouselResults(results);
        setCurrentSlideIndex(0);
      } else {
        setCarouselResults([]);
        setCurrentSlideIndex(0);
      }
    }
    loadCarousel();

    const unsubscribe = subscribeToImageEvents((data) => {
      if ([EVENTS.PHOTO_PROMOTED, EVENTS.PHOTO_ADDED, EVENTS.PHOTO_DEACTIVATED, EVENTS.HISTORY_CLEARED].includes(data.type)) {
        setTimeout(() => loadStoredImage(), 50);
      }
    });

    return () => unsubscribe();
  }, [activeSelfieId]);

  // Ping selfie activity to extend 20-minute expiry when user interacts with carousel
  useEffect(() => {
    if (activeSelfieId) {
      pingSelfieActivity(activeSelfieId);
    }
  }, [currentSlideIndex, carouselResults, activeSelfieId]);

  useEffect(() => {
    fetch(`${API_URL}/api/tryon/generations/${id}`)
      .then(res => {
        if (res.status === 404) throw userFacingError('This dress is no longer available, or the link has expired.');
        if (!res.ok) throw new Error(`generation ${res.status}`);
        return res.json();
      })
      .then(data => {
        setSourceGeneration(data);
        setLoading(false);
      })
      .catch(err => {
        // Never the browser's own "Failed to fetch".
        console.error('[CustomerTryon] load failed', err);
        setError(err.isUserFacing ? err.message : NETWORK_PROBLEM);
        setLoading(false);
      });
  }, [id]);

  // Clean up blob URLs and intervals to prevent massive memory leaks on mobile
  // IMPORTANT: Do NOT revoke if the floating animation is using this URL
  useEffect(() => {
    return () => {
      if (selectedImage && selectedImage.startsWith('blob:') && !isAnimatingRef.current) {
        URL.revokeObjectURL(selectedImage);
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [selectedImage]);

  const handleFileChange = async (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = await shrinkPicked(e.target.files[0]);
      // No size limit. The photograph is re-encoded through a canvas before it is sent
      // (toUploadableJpeg caps the long edge at 1600px), so a 40MB camera original leaves
      // this browser as a few hundred KB. Rejecting it here only ever turned away a photo
      // that was about to be shrunk anyway -- on a phone, usually the only photo they had.

      if (selectedImage && selectedImage.startsWith('blob:')) {
        URL.revokeObjectURL(selectedImage);
      }
      freshFileRef.current = file;
      setSelectedFile(file);
      setSelectedImage(URL.createObjectURL(file));
      setTryonState('initial');
      saveToHistory(file);
    }
  };

  const clearImage = async (e) => {
    e.stopPropagation();
    
    if (activeImageRef.current && selectedImage) {
      isAnimatingRef.current = true;
      const rect = activeImageRef.current.getBoundingClientRect();
      const urlToAnimate = selectedImage;
      setFloatingAnimation({ url: urlToAnimate, sourceRect: rect });
    } else if (selectedImage && selectedImage.startsWith('blob:')) {
      URL.revokeObjectURL(selectedImage);
    }
    
    freshFileRef.current = null;
    setSelectedImage(null);
    setSelectedFile(null);
    setTryonState('initial');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    await deactivateActiveImage();
  };

  const triggerFileBrowser = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    fileInputRef.current?.click();
  };

  const triggerCamera = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    cameraInputRef.current?.click();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const picked = e.dataTransfer.files[0];
      if (picked.type.startsWith('image/')) {
        const file = await shrinkPicked(picked);
        // No size limit. The photograph is re-encoded through a canvas before it is sent
        // (toUploadableJpeg caps the long edge at 1600px), so a 40MB camera original leaves
        // this browser as a few hundred KB. Rejecting it here only ever turned away a photo
        // that was about to be shrunk anyway -- on a phone, usually the only photo they had.

        if (selectedImage && selectedImage.startsWith('blob:')) {
          URL.revokeObjectURL(selectedImage);
        }
        freshFileRef.current = file;
        setSelectedFile(file);
        setSelectedImage(URL.createObjectURL(file));
        setTryonState('initial');
        saveToHistory(file);
      }
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const applyBackground = async () => {
    const targetUrl = carouselResults.length > 0 ? carouselResults[currentSlideIndex]?.resultImageUrl : resultImageUrl;
    const targetId = carouselResults.length > 0 ? carouselResults[currentSlideIndex]?.id : null;
    
    if (!targetUrl || isChangingBackground || !selectedBg) return;

    const bgOption = BACKGROUND_OPTIONS.find(bg => bg.id === selectedBg);
    if (!bgOption) return;

    setIsChangingBackground(true);
    setActionError('');

    try {
      const res = await fetch(`${API_URL}/api/tryon/change-background`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          imageUrl: targetUrl,
          backgroundId: selectedBg,
          generationId: id,
          ...guestFields()
        })
      });

      const data = await res.json();

      if (res.status === 403 && data.error === 'INSUFFICIENT_CREDITS') {
        setShowUpgradeModal(true);
        setIsChangingBackground(false);
        return;
      }
      if (data?.code === 'TRYON_PAUSED') throw userFacingError(data.error);
      if (res.status === 401 || res.status === 403) {
        handleAuthError(authProblem(res.status, data));
        setIsChangingBackground(false);
        return;
      }
      if (!res.ok) throw new Error(data.error || "Failed to change background");

      if (targetId) {
        const updatedRecord = await updateTryonResult(targetId, { resultImageUrl: data.url });
        if (updatedRecord) {
          setCarouselResults(prev => prev.map(r => r.id === targetId ? updatedRecord : r));
        } else {
          // Fallback update React state even if IndexedDB record expired
          setCarouselResults(prev => prev.map(r => r.id === targetId ? { ...r, resultImageUrl: data.url } : r));
        }
      } else {
        setResultImageUrl(data.url);
      }
      setSelectedBg(null);

      if (activeSelfieId) {
        pingSelfieActivity(activeSelfieId);
      }
    } catch (err) {
      // Real reason to the console only -- never to the person.
      console.error('[ChangeBackground]', err);
      setActionError(userFacingMessage(err));
    } finally {
      setIsChangingBackground(false);
    }
  };

  const applyModification = async () => {
    const targetUrl = carouselResults.length > 0 ? carouselResults[currentSlideIndex]?.resultImageUrl : resultImageUrl;
    const targetId = carouselResults.length > 0 ? carouselResults[currentSlideIndex]?.id : null;
    
    if (!targetUrl) return;

    setIsModifying(true);
    setActionError('');
    try {
      const response = await fetch(`${API_URL}/api/tryon/modify-outfit`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          imageUrl: targetUrl,
          modificationType: activeTab === 'sleeve' ? showcaseBlouse : showcaseNeck,
          generationId: id,
          ...guestFields()
        })
      });

      const result = await response.json();

      if (response.status === 403 && result.error === 'INSUFFICIENT_CREDITS') {
        setShowUpgradeModal(true);
        setIsModifying(false);
        return;
      }
      if (result?.code === 'TRYON_PAUSED') throw userFacingError(result.error);
      if (response.status === 401 || response.status === 403) {
        handleAuthError(authProblem(response.status, result));
        setIsModifying(false);
        return;
      }
      if (!response.ok) throw new Error(result.error || 'API Error');

      if (targetId) {
        const updatedRecord = await updateTryonResult(targetId, { resultImageUrl: result.resultImageUrl });
        if (updatedRecord) {
          setCarouselResults(prev => prev.map(r => r.id === targetId ? updatedRecord : r));
        } else {
          // Fallback update React state even if IndexedDB record expired
          setCarouselResults(prev => prev.map(r => r.id === targetId ? { ...r, resultImageUrl: result.resultImageUrl } : r));
        }
      } else {
        setResultImageUrl(result.resultImageUrl);
      }
      
      if (activeSelfieId) {
        pingSelfieActivity(activeSelfieId);
      }
    } catch (err) {
      // Real reason to the console only -- never to the person.
      console.error('[ModifyOutfit]', err);
      setActionError(userFacingMessage(err));
    } finally {
      setIsModifying(false);
    }
  };

  const startGeneration = async () => {
    if (!selectedImage || !sourceGeneration) return;

    setActionError('');
    setTryonState('generating');
    setProgress(0);

    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        const next = prev + Math.floor(Math.random() * 8) + 2;
        return next > 95 ? 95 : next;
      });
    }, 300);

    try {
      // Prefer the file the browser gave us; the stored copy is a fallback only.
      const sourceFile = freshFileRef.current || selectedFile;

      let human_image_url = null;
      if (sourceFile) {
        const uploaded = await uploadSelfie({
          apiUrl: API_URL,
          file: sourceFile,
          folder: 'user-uploads',
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
        });

        if (uploaded.unauthorized) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          handleAuthError(authToken ? 'expired' : 'guest_limit');
          return;
        }

        human_image_url = uploaded.url;
      }

      // A blob: URL is a local browser handle -- reaching here means no photo was uploaded.
      if (!human_image_url || human_image_url.startsWith('blob:')) {
        throw new Error('No uploaded photo available for generation');
      }

      const garment_image_url = sourceGeneration.resultImageUrl || sourceGeneration.garmentImageUrl;

      const lockedSelfieId = activeSelfieId;

      // Named before it is sent, so the result stays claimable if this response is lost.
      const clientRequestId = newClientRequestId();

      let genRes = null;
      let genData = {};
      let transportFailure = null;

      try {
        genRes = await fetch(`${API_URL}/api/tryon/generate`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({
            mode: 'with_garment',
            garment_image_url: garment_image_url,
            human_image_url,
            parent_generation_id: id,
            target_folder: 'results/tryon-results',
            client_request_id: clientRequestId,
            ...guestFields()
          }),
          // Stop holding a socket the network has already given up on. Hitting this is not
          // a failure -- the server is still working, and we go and collect the result below.
          signal: AbortSignal.timeout(GENERATION_REQUEST_TIMEOUT_MS)
        });
        // Deliberately NOT .catch(() => ({})). A body that will not parse means the response
        // was truncated, which is exactly the case that must trigger recovery rather than be
        // quietly turned into an empty object.
        genData = await genRes.json();
      } catch (err) {
        transportFailure = err;
      }

      // Refusals are decided by the server before any asset row exists, so they are settled
      // here and never polled for -- there would be nothing to find.
      if (genRes && !transportFailure) {
        if (genRes.status === 401 && genData.error === 'GUEST_LIMIT_REACHED') {
          if (intervalRef.current) clearInterval(intervalRef.current);
          handleAuthError('guest_limit');
          return;
        } else if (genRes.status === 403 && genData.error === 'INSUFFICIENT_CREDITS') {
          if (intervalRef.current) clearInterval(intervalRef.current);
          setShowUpgradeModal(true);
          setTryonState('initial');
          return;
        } else if (genRes.status === 401 || genRes.status === 403) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          handleAuthError('expired');
          return;
        }
      }

      // The try-on service is paused (its image provider refused for billing or quota): say so
      // plainly instead of waiting for a picture that will not come.
      if (genRes && !transportFailure && genData?.code === 'TRYON_PAUSED') throw userFacingError(genData.error);
      let finalUrl = genData?.result_image_url || null;

      if (!finalUrl) {
        // Either the connection died or the reply carried no image. The credit is already
        // spent and the server is very likely still finishing the picture, so wait for it
        // rather than throwing the work away. The progress bar keeps running on purpose.
        const recovered = await recoverGeneration({
          apiUrl: API_URL,
          clientRequestId,
          headers: getHeaders(),
          isCancelled: () => !isMountedRef.current
        });

        if (recovered?.status === 'COMPLETED') {
          finalUrl = recovered.result_image_url;
        } else if (recovered?.status === 'FAILED') {
          throw new Error(recovered.error || 'Generation failed');
        } else if (transportFailure) {
          throw new Error('The connection dropped and the try-on could not be recovered. Please try again.');
        } else if (genRes && !genRes.ok) {
          throw new Error(genData?.error || 'Generation failed');
        } else {
          throw new Error('The try-on did not come back. Please try again.');
        }
      }

      if (!isMountedRef.current) return;

      if (intervalRef.current) clearInterval(intervalRef.current);
      setProgress(100);
      setResultImageUrl(finalUrl);

      if (lockedSelfieId) {
        const savedRecord = await saveTryonResult({
          activeSelfieId: lockedSelfieId,
          garmentImageUrl: garment_image_url,
          resultImageUrl: finalUrl
        });
        if (savedRecord) {
          setCarouselResults(prev => [savedRecord, ...prev]);
          setCurrentSlideIndex(0);
        }
      }

      setTimeout(() => setTryonState('generated'), 400);

    } catch (err) {
      console.error(err);
      if (intervalRef.current) clearInterval(intervalRef.current);
      setTryonState('initial');
      setActionError(userFacingMessage(err));
    }
  };

  const handleBack = () => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else if (sourceGeneration?.vendorId) {
      navigate(`/shop/${sourceGeneration.vendorId}`);
    } else {
      navigate('/');
    }
  };

  // The choices' small pictures are fetched as soon as there is a result, so the phone sheet
  // opens full rather than filling in one picture at a time.
  useEffect(() => {
    if (tryonState !== 'generated') return;
    [...BACKGROUND_OPTIONS, ...SHOWCASE_BLOUSES, ...SHOWCASE_NECKS].forEach(o => { if (o.image) { const im = new Image(); im.src = thumb(o.image, 320); } });
  }, [tryonState]);

  if (loading) {
    return <BrandLoader full lines={['Bringing the outfit…', 'Pressing the pleats…', 'Pinning the drape…']} />;
  }

  if (error || !sourceGeneration) {
    return <ErrorScreen message={error || 'This dress is no longer available.'} onRetry={error === NETWORK_PROBLEM ? () => window.location.reload() : undefined} />;
  }

  const drapedDressUrl = sourceGeneration.resultImageUrl || sourceGeneration.garmentImageUrl;
  const displayResultUrl = carouselResults.length > 0 ? carouselResults[currentSlideIndex]?.resultImageUrl : resultImageUrl;

  const nextSlide = () => setCurrentSlideIndex(prev => Math.min(prev + 1, carouselResults.length - 1));
  const prevSlide = () => setCurrentSlideIndex(prev => Math.max(prev - 1, 0));

  /**
   * The same two moves, by dragging the picture.
   *
   * Only when there is more than one try-on to move between -- otherwise a swipe on a single
   * result would do nothing while still claiming the gesture from the page's scroll.
   */
  const carouselSwipe = swipeable({
    onNext: nextSlide,
    onPrev: prevSlide,
    enabled: carouselResults.length > 1
  });

  const handleCarouselDelete = async (e, resultId) => {
    e.stopPropagation();
    const success = await deleteTryonResult(resultId);
    if (success) {
      setCarouselResults(prev => prev.filter(r => r.id !== resultId));
      setCurrentSlideIndex(prev => Math.max(0, Math.min(prev, carouselResults.length - 2)));
    }
  };

  const isSareeLook = !sourceGeneration?.category || sourceGeneration.category.toUpperCase() === 'SAREE';
  const lookTitle = sourceGeneration.title || categoryLabel(sourceGeneration.category) || 'This look';
  const busy = isChangingBackground || isModifying;
  const editTabs = [
    { id: 'background', label: 'Background' },
    ...(isSareeLook ? [{ id: 'sleeve', label: 'Sleeves' }, { id: 'neck', label: 'Neck' }] : [])
  ];
  const tab = editTabs.some(t => t.id === activeTab) ? activeTab : 'background';
  const stripItems = tab === 'background'
    ? BACKGROUND_OPTIONS.map(b => ({ id: b.id, name: b.name, image: b.image, on: selectedBg === b.id, pick: () => setSelectedBg(b.id) }))
    : (tab === 'sleeve' ? SHOWCASE_BLOUSES : SHOWCASE_NECKS).map(o => ({
        id: o.id, name: o.name, image: o.image,
        on: (tab === 'sleeve' ? showcaseBlouse : showcaseNeck) === o.id,
        pick: () => (tab === 'sleeve' ? setShowcaseBlouse(o.id) : setShowcaseNeck(o.id))
      }));
  const goLogo = () => {
    // A customer page: the logo leads back into the customer side (see git history for why).
    if ((openedByVendor && authToken) || (!authToken && isGuestMode())) navigate('/workspace');
    else if (sourceGeneration?.vendorId) navigate(`/shop/${sourceGeneration.vendorId}`);
    else navigate('/');
  };

  const photoBox = (
    <div
      onDrop={handleDrop} onDragOver={handleDragOver} onDragEnter={handleDragEnter} onDragLeave={handleDragLeave}
      className={`relative rounded-lg transition-colors ${selectedImage ? 'bg-paper' : `border border-dashed ${isDragging ? 'border-ink bg-white' : 'border-[#cdbfae] bg-paper'}`}`}
    >
      {selectedImage ? (
        <div className="flex items-center gap-3 p-3">
          <img ref={activeImageRef} src={selectedImage} alt="Your photo" className="w-14 h-[74px] object-cover rounded-md pointer-events-none" />
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-medium text-ink">Your photo is ready</p>
            <p className="text-[12px] text-muted">Kept on this device for 20 minutes, for more try-ons.</p>
          </div>
          <div className="flex flex-col gap-1 shrink-0">
            <button type="button" onClick={triggerFileBrowser} className="text-[12.5px] font-medium text-accent hover:underline underline-offset-2">Change</button>
            <button type="button" onClick={clearImage} className="text-[12.5px] text-muted hover:text-ink">Remove</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-7 text-center">
          <img src="https://res.cloudinary.com/doiezptnn/image/upload/w_160,c_limit,f_auto,q_auto/v1782733465/79061311-f8ef-4542-88ea-4783015af68d_z2bhdi.png" alt="Example of a good photo" className="w-12 h-16 object-cover object-top rounded" />
          <p className="text-[13px] text-ink">Full length, standing straight and facing the camera</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={triggerFileBrowser} className="h-9 px-4 rounded-full border border-ink text-[13px] font-medium text-ink hover:bg-white flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Upload
            </button>
            {isTouch && (
              <button type="button" onClick={triggerCamera} className="h-9 px-4 rounded-full border border-line bg-white text-[13px] font-medium text-ink flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" /> Camera
              </button>
            )}
          </div>
          {!isTouch && <p className="text-[12px] text-muted">or drop a photo here</p>}
        </div>
      )}
    </div>
  );

  // The Change the look choices: pinned on a laptop, in a sheet from the bottom on a phone.
  const lookBody = (inSheet) => (
    <>
      <div className="flex items-center justify-between px-4 md:px-6 pt-3">
        <h3 id={inSheet ? 'look-sheet-title' : undefined} className="text-[14px] font-semibold">Change the look</h3>
        {!inSheet && (
        <button type="button" onClick={() => { if (inSheet) closeLook(); startGeneration(); }} disabled={busy || !selectedImage}
          className="flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink disabled:opacity-40">
          <RefreshCw className="w-3.5 h-3.5" /> Try again
        </button>
        )}
      </div>
      <div className="flex gap-5 px-4 md:px-6 border-b border-line" role="tablist">
        {editTabs.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} disabled={busy} onClick={() => setActiveTab(t.id)}
            className={`py-2.5 text-[13.5px] font-medium border-b-2 -mb-px ${tab === t.id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar px-4 md:px-6 py-3">
        {stripItems.map(it => (
          <button key={it.id} type="button" disabled={busy} onClick={it.pick} title={it.name} className="w-[84px] shrink-0 text-left disabled:opacity-50">
            <img src={thumb(it.image, 320)} alt="" onError={(e) => { if (e.currentTarget.src !== it.image) e.currentTarget.src = it.image; }} className={`w-[84px] h-[64px] object-cover rounded-md ring-2 ${it.on ? 'ring-ink' : 'ring-transparent'}`} />
            <span className={`block mt-1 text-[12px] leading-tight line-clamp-2 ${it.on ? 'text-ink' : 'text-muted'}`}>{it.name}</span>
          </button>
        ))}
      </div>
      <div className="px-4 md:px-6 pb-4">
        {actionError && <p role="alert" className="text-[13px] text-accent-dark mb-2">{actionError}</p>}
        {tab === 'background' && !selectedBg ? (
          <p className="h-11 grid place-items-center rounded-lg bg-paper text-[13px] text-muted">Tap a background above to see it on you</p>
        ) : (
          <button type="button" onClick={() => { if (inSheet) closeLook(); (tab === 'background' ? applyBackground : applyModification)(); }} disabled={busy}
            className="h-11 w-full rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:opacity-60">
            {busy ? 'Updating your picture\u2026' : tab === 'background' ? 'Apply this background' : (tab === 'sleeve' ? 'Apply these sleeves' : 'Apply this neckline')}
          </button>
        )}
      </div>
    </>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-white md:bg-paper font-sans text-ink antialiased">
      <Lightbox open={zoomOpen} src={displayResultUrl || ''} alt="You in this look, full size" zoomable onClose={() => setZoomOpen(false)} />
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />

      <header className="h-14 shrink-0 bg-white border-b border-line flex items-center gap-3 px-3 md:px-6">
        <button type="button" onClick={handleBack} aria-label="Back" className="size-9 grid place-items-center rounded-md text-muted hover:bg-soft hover:text-ink">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={goLogo} aria-label="TryOn2Buy" className="relative tap-target">
          <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy" className="h-6 md:h-8 object-contain" />
        </button>
        <span className="flex-1" />
        <span className="hidden sm:inline text-[13px] text-muted">Personal fitting</span>
        <HowItWorks page="shopper" />
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto overscroll-y-contain md:overflow-hidden">
        {/* The look and the photo */}
        <aside className="md:w-[380px] shrink-0 bg-white md:border-r border-line md:overflow-y-auto">
          <div className="flex gap-4 p-4 md:p-5 border-b border-line">
            <img src={thumb(drapedDressUrl, 320)} alt={lookTitle} className="w-20 md:w-24 aspect-[3/4] object-cover object-top rounded-lg bg-soft shrink-0" />
            <div className="min-w-0 self-center">
              <p className="text-[12px] text-muted">You are trying on</p>
              <p className="font-serif text-[22px] leading-tight line-clamp-2">{lookTitle}</p>
              {sourceGeneration.category && categoryLabel(sourceGeneration.category) !== lookTitle && <p className="text-[12.5px] text-muted mt-0.5">{categoryLabel(sourceGeneration.category)}</p>}
            </div>
          </div>
          <div className="p-4 md:p-5">
            <div className="flex items-baseline justify-between gap-3 mb-2.5">
              <h3 className="text-[13px] font-semibold">Your photo</h3>
              <PoseGuideLink />
            </div>
            {photoBox}
            <p className="flex items-center gap-1.5 text-[12px] text-muted mt-2.5"><Lock className="w-3.5 h-3.5 shrink-0" /> Used only for this try-on, never shared.</p>
          </div>
        </aside>

        {/* The picture */}
        <main className="flex-1 min-w-0 min-h-[560px] md:min-h-0 flex flex-col bg-paper">
          <div className="flex-1 min-h-0 flex items-center justify-center p-4 md:p-6">
            <div className="relative h-full max-h-[72vh] md:max-h-none aspect-[3/4] max-w-full rounded-lg overflow-hidden bg-[#ece4d8]">
              {tryonState !== 'generated' && (
                <img src={drapedDressUrl} alt="The look" className={`w-full h-full object-cover transition-opacity ${tryonState === 'generating' ? 'opacity-35' : ''}`} />
              )}
              {tryonState === 'generated' && (
                <div {...carouselSwipe} className="absolute inset-0">
                  <ResultReveal src={displayResultUrl} alt="You in this look" dim={busy} className="w-full h-full object-cover" />
                </div>
              )}
              {(tryonState === 'generating' || busy) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/40">
                  <SafeLottie src={LOTTIE_FITTING} size={160} />
                  {tryonState === 'generating' && (
                    <div className="w-48 h-1 rounded-full bg-white/70 overflow-hidden"><div className="h-full bg-ink transition-all duration-500" style={{ width: `${Math.max(4, progress)}%` }} /></div>
                  )}
                  <span className="text-[13px] font-medium text-ink">{tryonState === 'generating' ? 'Fitting it on you, about 30 seconds' : 'Updating your picture'}</span>
                </div>
              )}
              {tryonState === 'initial' && (
                <span className="absolute left-3 bottom-3 rounded bg-white/90 px-2 py-1 text-[12px]">The look you will try on</span>
              )}
              {tryonState === 'generated' && displayResultUrl && !busy && (
                <button type="button" onClick={() => setZoomOpen(true)} aria-label="View full size"
                  className="absolute top-2 right-2 size-10 rounded-full bg-white/90 grid place-items-center shadow-sm text-ink hover:bg-white">
                  <Eye className="w-5 h-5" />
                </button>
              )}
              {tryonState === 'generated' && carouselResults.length > 1 && (
                <>
                  {currentSlideIndex > 0 && (
                    <button onClick={prevSlide} aria-label="Previous try-on" className="absolute left-2 top-1/2 -translate-y-1/2 size-9 rounded-full bg-white/90 grid place-items-center shadow-sm"><ChevronLeft className="w-5 h-5" /></button>
                  )}
                  {currentSlideIndex < carouselResults.length - 1 && (
                    <button onClick={nextSlide} aria-label="Next try-on" className="absolute right-2 top-1/2 -translate-y-1/2 size-9 rounded-full bg-white/90 grid place-items-center shadow-sm rotate-180"><ChevronLeft className="w-5 h-5" /></button>
                  )}
                </>
              )}
            </div>
            {tryonState === 'generated' && carouselResults.length > 1 && (
              <div className="hidden md:flex flex-col gap-2 ml-3 max-h-full overflow-y-auto no-scrollbar">
                {carouselResults.map((res, idx) => (
                  <div key={res.id} className="relative group/thumb">
                    <button type="button" onClick={() => setCurrentSlideIndex(idx)} aria-label={`Try-on ${idx + 1}`}>
                      <img src={res.resultImageUrl} alt="" className={`w-14 aspect-[3/4] object-cover rounded-md ring-2 ${currentSlideIndex === idx ? 'ring-ink' : 'ring-transparent opacity-70 hover:opacity-100'}`} />
                    </button>
                    <button type="button" onClick={(e) => handleCarouselDelete(e, res.id)} aria-label="Remove this try-on"
                      className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-white text-ink shadow grid place-items-center opacity-0 group-hover/thumb:opacity-100"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {tryonState === 'generated' ? (
            <>
              {/* Laptop: pinned under the picture, as before. */}
              <div className="hidden md:block md:sticky md:bottom-0 shrink-0 bg-white border-t border-line">
                {lookBody(false)}
              </div>
              {/* Phone: one button under the picture; the choices come up from the bottom when asked for. */}
              <div className="md:hidden sticky bottom-0 shrink-0 bg-white border-t border-line px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] flex gap-2.5">
                <button ref={lookBtnRef} type="button" onClick={() => setLookOpen(true)} disabled={busy} aria-haspopup="dialog" aria-expanded={lookOpen}
                  className="h-12 flex-1 rounded-lg bg-ink text-white text-[15px] font-medium flex items-center justify-center gap-2 disabled:opacity-60">
                  <Palette className="w-[18px] h-[18px]" /> {busy ? 'Updating your picture\u2026' : 'Change the look'}
                </button>
                <button type="button" onClick={startGeneration} disabled={busy || !selectedImage} aria-label="Try again"
                  className="h-12 w-12 shrink-0 rounded-lg border border-line grid place-items-center text-ink disabled:opacity-40">
                  <RefreshCw className="w-[18px] h-[18px]" />
                </button>
              </div>
              <LookSheet open={lookOpen} onClose={closeLook}>{lookBody(true)}</LookSheet>
            </>
          ) : (
            <div className="sticky bottom-0 shrink-0 bg-white border-t border-line px-4 md:px-6 py-3">
              {actionError && <p role="alert" className="text-[13px] text-accent-dark mb-2">{actionError}</p>}
              <button type="button" onClick={startGeneration} disabled={!selectedImage || tryonState === 'generating'}
                className="h-12 w-full rounded-lg bg-accent text-white text-[15px] font-medium hover:bg-accent-dark disabled:bg-[#d9cfc2]">
                {tryonState === 'generating' ? 'Fitting it on you\u2026' : 'See myself in this'}
              </button>
              <p className="text-[12px] text-muted mt-2 text-center">{tryonState === 'generating' ? 'About 30 seconds.' : selectedImage ? 'Ready. About 30 seconds.' : 'Add your photo above to start.'}</p>
            </div>
          )}
        </main>
      </div>

      <VendorLimitModal isOpen={showVendorLimitModal} onClose={() => setShowVendorLimitModal(false)} userType={limitVariant} allowGuest />
      {/* Out of credits here means the SHOP's customer try-ons are used up. */}
      <VendorUpgradeModal isOpen={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} userType={openedByVendor ? 'vendor' : 'customer'} />
      <ImageHistoryDock />
      {floatingAnimation && (
        <FloatingImageAnimation
          imageUrl={floatingAnimation.url}
          sourceRect={floatingAnimation.sourceRect}
          onComplete={() => {
            if (floatingAnimation.url.startsWith('blob:')) URL.revokeObjectURL(floatingAnimation.url);
            isAnimatingRef.current = false;
            setFloatingAnimation(null);
          }}
        />
      )}
    </div>
  );
}
