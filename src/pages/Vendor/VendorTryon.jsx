import React, { useState, useEffect, useRef } from 'react';
import { API_URL } from '../../config';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Upload, Camera, X, Shirt, Eye, Palette, RefreshCw } from 'lucide-react';
import SafeLottie, { LOTTIE_FITTING } from '../../components/ui/SafeLottie';
import { ResultReveal, Lightbox, BottomSheet as LookSheet } from '../../components/ui/motionKit';
import { thumb } from '../../utils/thumb';
import VendorLimitModal from '../../components/VendorLimitModal';
import VendorUpgradeModal from '../../components/VendorUpgradeModal';
import ImageHistoryDock from '../../components/ImageHistoryDock';
import FloatingImageAnimation from '../../components/FloatingImageAnimation';
import { userFacingError, newClientRequestId, recoverGeneration, userFacingMessage } from '../../utils/generationRecovery';
import { swipeable } from '../../utils/swipe';
import { createPhotoDock, SHARED_RETENTION_MS, SHARED_GARMENT_LIMIT } from '../../utils/photoDock';
import { getVendorToken, clearVendorSession, authProblem, homePath } from '../../utils/auth';
import { BrandLoader } from '../../components/RouteLoading';
import { categoryLabel } from '../../utils/categories';
import AppBar, { BarButton } from '../../components/ui/AppBar';
import { B2B_LINKS } from '../../components/ui/b2bLinks';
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
  { id: 'full-sleeve',  name: 'Full Sleeve',  image: '/assets/blouse/full_sleeve.png' },
  { id: 'sleeveless',   name: 'Sleeveless',   image: '/assets/blouse/sleeve_less.png' }
];

const SHOWCASE_NECKS = [
  { id: 'boat-neck',    name: 'Boat Neck',    image: '/assets/neck/boat_neck.png' },
  { id: 'round-neck',   name: 'Round Neck',   image: '/assets/neck/round_neck.png' },
  { id: 'collar-neck',  name: 'Collar Neck',  image: '/assets/neck/collar_neck.png' }
];

export default function VendorTryon() {
  const { id } = useParams();
  const navigate = useNavigate();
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

  /**
   * The SHARED dock: this shop's photographs, on the server, the same on every device the
   * account is signed in on.
   *
   * Only this page. The shopper-facing try-on pages keep the browser's own dock, because a
   * customer scanning a QR code has no account -- and because sharing their photograph into
   * a shop-wide dock is not a thing to do by accident.
   *
   * Created once: a new dock object each render would restart the poll continuously.
   */
  const [dock] = useState(() => createPhotoDock({
    shared: true,
    apiUrl: API_URL,
    getToken: () => localStorage.getItem('vendor_token')
  }));
  const [dockPhotoId, setDockPhotoId] = useState(null);
  // Set only when the outfit THIS device is working on is removed from the shop's list by
  // somebody else. A note, never an interruption -- see the effect further down.
  const [outfitWithdrawn, setOutfitWithdrawn] = useState(false);
  const [photoWithdrawn, setPhotoWithdrawn] = useState(false);
  useEffect(() => {
    if (!photoWithdrawn) return undefined;
    const t = setTimeout(() => setPhotoWithdrawn(false), 8000);
    return () => clearTimeout(t);
  }, [photoWithdrawn]);

  /**
   * The notice takes itself away after two seconds.
   *
   * It used to sit there until somebody pressed Dismiss, which is the wrong ask: whoever is
   * standing at the counter has a customer in front of them, and a small box in the corner
   * demanding a click is one more thing between them and the fitting. Nothing about the page
   * is blocked by it, so nothing about it needs acknowledging -- it is a note, and a note
   * that has been read should leave on its own.
   *
   * Cleared on the way out so a second withdrawal that lands while the first is still showing
   * gets its own full two seconds rather than inheriting what is left of them.
   */
  useEffect(() => {
    if (!outfitWithdrawn) return;
    const timer = setTimeout(() => setOutfitWithdrawn(false), 2000);
    return () => clearTimeout(timer);
  }, [outfitWithdrawn]);
  const [floatingAnimation, setFloatingAnimation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loadedFor, setLoadedFor] = useState(null);
  const [sourceGeneration, setSourceGeneration] = useState(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  
  const [tryonState, setTryonState] = useState('initial'); // 'initial', 'generating', 'generated'
  const [progress, setProgress] = useState(0);
  const [resultImageUrl, setResultImageUrl] = useState(null);
  
  const [carouselResults, setCarouselResults] = useState([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  
  const [isChangingBackground, setIsChangingBackground] = useState(false);
  const [selectedBg, setSelectedBg] = useState(null);

  const [showcaseBlouse, setShowcaseBlouse] = useState('elbow-sleeve');
  const [showcaseNeck, setShowcaseNeck] = useState('round-neck');
  const [activeTab, setActiveTab] = useState('background');
  const [actionError, setActionError] = useState('');
  const isTouch = useIsTouchDevice();
  const [isModifying, setIsModifying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const lookBtnRef = useRef(null);
  const closeLook = () => { setLookOpen(false); setTimeout(() => lookBtnRef.current?.focus({ preventScroll: true }), 0); };

  const [authToken, setAuthToken] = useState(() => getVendorToken());
  const [showVendorLimitModal, setShowVendorLimitModal] = useState(false);
  const [limitVariant, setLimitVariant] = useState('guest');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  /**
   * @param {'guest_limit' | 'expired'} kind
   *
   * This page is behind the vendor login, yet every refusal showed the guest wording --
   * "Free Trial Ended -- Login as Vendor" -- to somebody already logged in as a vendor. An
   * expired login now says so and offers to log in again, returning to this same try-on.
   */
  const handleAuthError = (kind = 'guest_limit') => {
    if (kind === 'expired') {
      clearVendorSession();
      setAuthToken(null);
    }
    setLimitVariant(kind === 'expired' ? 'expired' : 'guest');
    setShowVendorLimitModal(true);
    setTryonState('initial');
  };

  const getHeaders = () => {
    return {
      'Content-Type': 'application/json',
      ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
    };
  };


  useEffect(() => {
    // Wait for explicit action
  }, [authToken]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  /**
   * What this shop currently has in its dock, from the server.
   *
   * Replaces the IndexedDB read this page used to do. The active photograph, and the try-ons
   * made from it, now come from the account rather than from this browser -- which is the
   * whole feature: the counter tablet and the owner's laptop see the same thing.
   *
   * selectedFile stays null on purpose. A shared photograph is a URL that already exists on
   * the server, so there is no File to hold and nothing to upload again at generation time.
   */
  /**
   * Puts one of the shop's photographs into the upload slot.
   *
   * The ONLY thing that changes which photograph this page is working with. Nothing else
   * does it -- not the poll, not another device.
   */
  const applyPhoto = React.useCallback((photo) => {
    setDockPhotoId(photo?.id || null);
    setSelectedFile(null);
    setSelectedImage(prev => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return photo?.imageUrl || null;
    });
    setCarouselResults(photo?.results || []);
    setCurrentSlideIndex(0);
  }, []);

  /**
   * Puts one of the shop's garments into the page, keeping the photograph already in the slot.
   *
   * The counterpart to applyPhoto: one changes who is being dressed, this changes what they
   * are wearing, and neither disturbs the other. That is the whole point -- somebody who has
   * just finished a try-on and opens the dock to try the next outfit should not have to find
   * and re-pick the customer's photograph in between.
   *
   * This used to be a plain navigate() to the garment's page. Same destination, but arriving
   * as a fresh page: the photograph in the slot was gone, and whoever was serving had to set
   * it up again with the customer standing there. The navigate stays -- the page is addressed
   * by the garment and the URL has to keep saying which one, or a refresh would go back to
   * the previous outfit -- but because the route pattern is unchanged React only swaps the
   * parameter. The component is not remounted, so selectedImage and the dock photograph
   * survive it and the effect keyed on `id` simply fetches the new garment.
   *
   * The RESULT is cleared, and that is not the same as clearing the photograph. A generated
   * image belongs to a pair -- this person, that outfit -- so leaving the previous garment's
   * result on screen under a new garment's name would be showing something untrue. It is not
   * lost: it stays in the dock under the photograph it was made from, which is where past
   * try-ons live.
   */
  const applyGarment = React.useCallback((garment) => {
    const assetId = garment?.primaryAssetId;
    if (!assetId || assetId === id) return;

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setTryonState('initial');
    setProgress(0);
    setResultImageUrl(null);
    setSelectedBg(null);

    // replace, not push: flipping between four outfits should not put four entries in the
    // history for the back button to walk through one at a time.
    navigate(`/vendor/preview/${assetId}`, { replace: true });
  }, [id, navigate]);

  /** Re-reads the try-ons under the photograph already in the slot. Never changes the slot. */
  const refreshResults = React.useCallback(async () => {
    if (!dockPhotoId) return;
    try {
      const photos = await dock.list();
      if (!isMountedRef.current) return;
      const mine = photos.find(p => p.id === dockPhotoId);
      // Gone from another device: leave the photograph on screen rather than blanking the
      // page mid-session. The next explicit pick will sort it out.
      if (mine) setCarouselResults(mine.results || []);
    } catch (err) {
      console.error('[VendorTryon] could not refresh try-ons', err);
    }
  }, [dock, dockPhotoId]);

  /**
   * On arrival -- and only on arrival -- start from whatever the shop last selected.
   *
   * A sensible starting point on a device that has just been opened, and the last moment
   * anything remote is allowed to decide what is in the slot. From here the photograph
   * changes only when somebody picks one out of the dock.
   *
   * The dock itself keeps polling, so its list stays current across devices. That is the part
   * that should follow the shop; the photograph being worked on is not, because swapping it
   * under someone mid-session is the disruption this arrangement exists to avoid.
   */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const photos = await dock.list();
        if (cancelled || !isMountedRef.current) return;
        applyPhoto(photos.find(p => p.isActive) || null);
      } catch (err) {
        console.error('[VendorTryon] could not read the shared dock', err);
      }
    })();
    return () => { cancelled = true; };
  }, [dock, applyPhoto]);

  // Tell the server the photograph is still in use, so it is not aged out from under
  // someone who is still working with it on another device.
  useEffect(() => {
    if (dockPhotoId) dock.touch(dockPhotoId);
  }, [currentSlideIndex, dockPhotoId, dock]);

  /**
   * Say that this outfit is being worn, for as long as this page is open.
   *
   * Deleting an outfit erases the try-ons made with it, and a colleague on another device can
   * be in the middle of exactly that. This beat is what lets the dock ask "someone is trying
   * this on right now -- delete anyway?" instead of taking their work without a word.
   *
   * Thirty seconds against a ninety-second window on the server, so a lost beat costs a
   * warning rather than somebody's session. Beats immediately on arrival too: the risky moment
   * is the first minute, when a colleague has just seen the outfit appear in their dock.
   */
  useEffect(() => {
    if (!id) return;
    dock.touchGarment?.(id);
    const beat = setInterval(() => dock.touchGarment?.(id), 30000);
    return () => clearInterval(beat);
  }, [id, dock]);

  /**
   * The same beat for the PHOTOGRAPH in the slot, and it matters more than the garment's.
   *
   * Two things went wrong without it, both of them mid-customer and both silent.
   *
   * The photograph expires twenty minutes after it was last used, and "used" was only
   * recorded when somebody picked it up or generated with it. A customer who is being fitted
   * -- looking, deciding, talking -- is using it the whole time and touching nothing. Twenty
   * minutes of that and the sweep deleted their photograph out from under the fitting.
   *
   * And deleting a photograph on another device gave no warning at all, because nothing was
   * recording that this one was in use. A garment had that protection from the start; the
   * customer standing in front of somebody did not.
   *
   * One beat fixes both: touchPhoto records lastUsedAt (keeps it alive) and inUseAt (makes a
   * delete elsewhere ask first). Thirty seconds against the server's ninety-second window,
   * so a lost beat costs a warning, never the session.
   */
  useEffect(() => {
    if (!dockPhotoId) return;
    dock.touch(dockPhotoId);
    const beat = setInterval(() => dock.touch(dockPhotoId), 30000);
    return () => clearInterval(beat);
  }, [dockPhotoId, dock]);

  /**
   * Notice -- never interrupt -- when this outfit is taken off the shop's list.
   *
   * The rule this enforces is worth stating plainly: **a delete on another device must never
   * end a try-on in progress here.** It cannot, structurally, because deleting an outfit
   * removes its try-on RESULTS and never the garment itself, so this page keeps its garment,
   * its photograph and its ability to generate. What did happen silently was that results
   * already on screen vanished at the next refresh with nothing to explain why.
   *
   * So: watch for our own outfit leaving the list, say so once, quietly, and change nothing
   * else. No navigation, no cleared slot, no blocked button.
   *
   * Only a TRANSITION counts. An outfit with no try-ons yet is legitimately absent from the
   * list, and warning about that on arrival would be crying wolf on the normal case.
   */
  /**
   * What the outfit looked like the last time it WAS on the list.
   *
   * Needed because "gone from the list" has three causes and only one of them is worth
   * telling anybody about:
   *
   *   - somebody removed it            -> say so
   *   - its twenty minutes ran out     -> say nothing; that is the dock working
   *   - it fell off the end of a full list, pushed out by newer try-ons -> say nothing
   *
   * The old check treated all three as a removal, so the note appeared when nothing had been
   * deleted at all -- which on a quiet afternoon is the COMMON case, because every outfit
   * eventually expires. Crying wolf on the normal case is worse than staying silent on the
   * rare one, and it taught people to ignore the note.
   */
  const lastSeenRef = useRef(null);
  useEffect(() => {
    if (!dock.shared || !id) return;
    let stop = false;

    const look = async () => {
      try {
        const garments = await dock.garments();
        const mine = garments.find(g => g.primaryAssetId === id);
        if (stop || !isMountedRef.current) return;

        if (mine) {
          lastSeenRef.current = { lastTriedAt: mine.lastTriedAt, listSize: garments.length };
          setOutfitWithdrawn(false);
          return;
        }

        const seen = lastSeenRef.current;
        if (!seen) return;                 // never listed: nothing was taken away

        // Old enough to have expired on its own. The dock promised twenty minutes and kept it.
        const age = Date.now() - new Date(seen.lastTriedAt).getTime();
        if (age >= SHARED_RETENTION_MS) { lastSeenRef.current = null; return; }

        // The list was full when we last looked, so it may simply have been crowded out.
        if (seen.listSize >= SHARED_GARMENT_LIMIT) { lastSeenRef.current = null; return; }

        // Still well inside its window, on a list with room: somebody removed it.
        lastSeenRef.current = null;
        setOutfitWithdrawn(true);
      } catch {
        // Offline. Not worth a word; the next look sorts it out.
      }
    };

    look();
    const unsubscribe = dock.subscribe(() => look());
    return () => { stop = true; unsubscribe(); };
  }, [dock, id]);

  /** The photograph in the slot was deleted on another device: take it off here too, with a word. */
  const generatingRef = useRef(false);
  useEffect(() => { generatingRef.current = tryonState === 'generating'; }, [tryonState]);
  useEffect(() => {
    if (!dock.shared || !dockPhotoId) return undefined;
    let stop = false;
    const check = async () => {
      try {
        const photos = await dock.list();
        if (stop || !isMountedRef.current || generatingRef.current) return;
        if (!photos.some(p => p.id === dockPhotoId)) { applyPhoto(null); setPhotoWithdrawn(true); }
      } catch { /* offline: the next poll decides */ }
    };
    const unsubscribe = dock.subscribe(() => check());
    return () => { stop = true; unsubscribe(); };
  }, [dock, dockPhotoId, applyPhoto]);

  useEffect(() => {
    // Every answer is stamped with the outfit it belongs to (loadedFor). Picking another outfit
    // from the dock on the "no longer here" screen changes the id, and the old error used to
    // stay up over the outfit that had loaded; now anything not stamped with the current id
    // simply counts as still loading.
    let stale = false;
    fetch(`${API_URL}/api/tryon/generations/${id}`)
      .then(res => {
        if (!res.ok) throw new Error("Dress not found or link expired");
        return res.json();
      })
      .then(data => {
        // A slower reply for an outfit flipped past must not overwrite the current one.
        if (stale) return;
        setSourceGeneration(data);
        setError(null);
        setLoadedFor(id);
        setLoading(false);
      })
      .catch(err => {
        if (stale) return;
        setError(err.message);
        setLoadedFor(id);
        setLoading(false);
      });
    return () => { stale = true; };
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

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      // No size limit. The photograph is re-encoded through a canvas before it is sent
      // (toUploadableJpeg caps the long edge at 1600px), so a 40MB camera original leaves
      // this browser as a few hundred KB. Rejecting it here only ever turned away a photo
      // that was about to be shrunk anyway -- on a phone, usually the only photo they had.

      if (selectedImage && selectedImage.startsWith('blob:')) {
        URL.revokeObjectURL(selectedImage);
      }
      freshFileRef.current = file;
      setTryonState('initial');
      // Uploaded and recorded against the account, then re-read, so the photograph appears
      // on every signed-in device rather than only in this browser.
      addToSharedDock(file);
    }
  };

  /**
   * Puts a freshly picked photograph into the shop's dock.
   *
   * Uploading happens here rather than at generation time, because a photograph that only
   * exists as bytes in this browser cannot appear on the owner's laptop. The cost is that a
   * photograph picked and never used is still uploaded -- which is the price of the dock
   * being shared at all.
   */
  const addToSharedDock = async (file) => {
    try {
      const added = await dock.add(file);
      // The shared dock needs a working login, so a refused upload here is an expired one.
      if (!added) { handleAuthError('expired'); return; }
      // Picking a photograph here is this person's own action, so it goes into the slot.
      applyPhoto(added);
    } catch (err) {
      console.error('[VendorTryon] could not add to the shared dock', err);
      setActionError(userFacingMessage(err));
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
    // Empties the slot here, and drops the shop-wide "start here" mark so a device opening
    // later does not begin on a photograph nobody is working with. The photograph itself
    // stays in the dock, and no other open page has its slot changed.
    applyPhoto(null);
    await dock.deactivate();
  };

  const triggerFileBrowser = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    fileInputRef.current?.click();
  };

  const triggerCamera = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    cameraInputRef.current?.click();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        // No size limit. The photograph is re-encoded through a canvas before it is sent
        // (toUploadableJpeg caps the long edge at 1600px), so a 40MB camera original leaves
        // this browser as a few hundred KB. Rejecting it here only ever turned away a photo
        // that was about to be shrunk anyway -- on a phone, usually the only photo they had.

        if (selectedImage && selectedImage.startsWith('blob:')) {
          URL.revokeObjectURL(selectedImage);
        }
        freshFileRef.current = file;
        setTryonState('initial');
        addToSharedDock(file);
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

    setActionError(''); setIsChangingBackground(true);
    
    try {
      const res = await fetch(`${API_URL}/api/tryon/change-background`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          imageUrl: targetUrl,
          backgroundId: selectedBg,
          generationId: id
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
        setCarouselResults(prev => prev.map(r => r.id === targetId ? { ...r, resultImageUrl: data.url } : r));
      } else {
        setResultImageUrl(data.url);
      }
      setSelectedBg(null);

      if (dockPhotoId) dock.touch(dockPhotoId);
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

    setActionError(''); setIsModifying(true);
    try {
      const response = await fetch(`${API_URL}/api/tryon/modify-outfit`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          imageUrl: targetUrl,
          modificationType: activeTab === 'sleeve' ? showcaseBlouse : showcaseNeck,
          generationId: id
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
        setCarouselResults(prev => prev.map(r => r.id === targetId ? { ...r, resultImageUrl: result.resultImageUrl } : r));
      } else {
        setResultImageUrl(result.resultImageUrl);
      }
      
      if (dockPhotoId) dock.touch(dockPhotoId);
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
    
    setActionError(''); setTryonState('generating');
    setProgress(0);

    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        const next = prev + Math.floor(Math.random() * 8) + 2;
        return next > 95 ? 95 : next;
      });
    }, 300);

    try {
      // The photograph is already on the server: it was uploaded when it went into the
      // shared dock, which is what lets the other devices see it. Nothing to upload here.
      const human_image_url = selectedImage;

      // A blob: URL would mean a local handle that no other device could resolve.
      if (!human_image_url || human_image_url.startsWith('blob:')) {
        throw new Error('No shared dock photo available for generation');
      }

      const garment_image_url = sourceGeneration.resultImageUrl || sourceGeneration.garmentImageUrl;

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
            // Files this try-on under the dock photograph it was made from, so every signed-in
            // device sees it grouped under the right person.
            dock_photo_id: dockPhotoId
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

      // The result recorded itself against the dock photograph server-side, via the
      // dock_photo_id sent above. Only the try-ons are re-read -- the photograph in the slot
      // stays exactly where it is.
      await refreshResults();
      // The list comes back newest first; without this a vendor on slide 3 saw an old try-on.
      setCurrentSlideIndex(0);

      setTimeout(() => setTryonState('generated'), 400);

    } catch (err) {
      console.error(err);
      if (intervalRef.current) clearInterval(intervalRef.current);
      setTryonState('initial');
      setActionError(userFacingMessage(err));
    }
  };

  // Merchants and B2B clients both use this page; "back" and "home" used to mean the B2B
  // catalogue for everyone, so a merchant from the workspace gallery landed on the B2B portal.
  const handleBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(homePath());
  };

  // The choices' small pictures are fetched as soon as there is a result, so the phone sheet
  // opens full. Kept above the early returns below: hooks must run on every render.
  useEffect(() => {
    if (tryonState !== 'generated') return;
    [...BACKGROUND_OPTIONS, ...SHOWCASE_BLOUSES, ...SHOWCASE_NECKS].forEach(o => { if (o.image) { const im = new Image(); im.src = thumb(o.image, 320); } });
  }, [tryonState]);

  if (loading || loadedFor !== id) {
    return <BrandLoader full lines={['Bringing the outfit…', 'Pressing the pleats…', 'Pinning the drape…']} />;
  }

  /**
   * A garment that is gone, with a way out of it.
   *
   * This was a single line of centred red capitals -- "DRESS NOT FOUND OR LINK EXPIRED" -- and
   * nothing else on the page. No buttons, no links, not even the dock. Somebody who arrived
   * from a bookmark, a link a colleague sent them, or the browser's back button was simply
   * stuck: the only escape was knowing to press back again or to retype a URL, with a customer
   * standing there.
   *
   * It became much easier to reach the moment outfits could be deleted, which is how it turned
   * up -- pressing back after switching outfits landed on one whose try-ons had been erased.
   *
   * So: say what happened in a sentence rather than shouting an error code, and offer the two
   * things a person actually wants next. The dock stays mounted underneath, because "show me
   * the other outfits" is the most likely answer of all and it is already right there.
   */
  if (error || !sourceGeneration) {
    return (
      <div className="min-h-[100dvh] bg-[#ede8df] flex flex-col items-center justify-center px-6 text-center">
        <Shirt className="w-10 h-10 text-[#c4b8a8] mb-4" />
        <p className="font-sans text-[13px] tracking-wide text-[#5c5349] max-w-sm leading-relaxed">
          This outfit is no longer here. It may have been removed from the shop, or the link
          may have expired.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
          <button
            onClick={() => navigate(homePath())}
            className="px-5 py-2.5 bg-[#1a202c] text-white font-sans text-[11px] uppercase tracking-widest hover:bg-[#2d3748] transition-colors"
          >
            Back to your outfits
          </button>
          <button
            onClick={() => navigate('/workspace')}
            className="px-5 py-2.5 border border-[#c4b8a8] text-[#5c5349] font-sans text-[11px] uppercase tracking-widest hover:bg-[#e3ddd2] transition-colors"
          >
            Start a new try-on
          </button>
        </div>

        {/* Still mounted, deliberately. The shop's other outfits and photographs are the most
            likely thing wanted next, and they are already loaded. */}
        <ImageHistoryDock dock={dock} onPick={applyPhoto} onPickGarment={applyGarment} currentPhotoId={dockPhotoId} />
      </div>
    );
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
    try {
      await dock.removeResult(resultId);
      setCarouselResults(prev => prev.filter(r => r.id !== resultId));
      setCurrentSlideIndex(prev => Math.max(0, Math.min(prev, carouselResults.length - 2)));
      await refreshResults();
    } catch (err) {
      console.error('[VendorTryon] could not remove the try-on', err);
      setActionError(userFacingMessage(err));
    }
  };

  const busyNow = tryonState === 'generating' || isModifying || isChangingBackground;
  const isSareeLook = !sourceGeneration?.category || sourceGeneration?.category.toUpperCase() === 'SAREE';
  const editTabs = isSareeLook ? ['background', 'sleeve', 'neck'] : ['background'];
  const editTab = editTabs.includes(activeTab) ? activeTab : 'background';
  const tabLabel = { background: 'Background', sleeve: 'Sleeves', neck: 'Neckline' };
  const optionsFor = editTab === 'sleeve' ? SHOWCASE_BLOUSES : SHOWCASE_NECKS;
  const chosenFor = editTab === 'sleeve' ? showcaseBlouse : showcaseNeck;
  const chooseFor = editTab === 'sleeve' ? setShowcaseBlouse : setShowcaseNeck;

  const photoPanel = (
    <section className="px-5 py-4 border-b border-line">
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
      <h3 className="text-[13px] font-semibold mb-2.5">Customer photo</h3>
      <div
        onDrop={handleDrop} onDragOver={handleDragOver} onDragEnter={handleDragEnter} onDragLeave={handleDragLeave}
        className={`rounded-lg ${selectedImage ? '' : `border border-dashed ${isDragging ? 'border-ink bg-white' : 'border-[#cdbfae] bg-paper'}`}`}
      >
        {selectedImage ? (
          <div className="flex items-center gap-3">
            <img ref={activeImageRef} src={thumb(selectedImage, 320)} alt="Customer photo" className="w-16 h-[86px] object-cover rounded-md bg-soft pointer-events-none" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium">Photo ready</p>
              <p className="text-[12px] text-muted">Kept for 20 minutes, on every device of this shop.</p>
              <div className="flex gap-2 mt-2">
                <button type="button" onClick={triggerFileBrowser} className="h-10 px-4 rounded-md border border-line text-[13px] font-medium hover:bg-paper">Replace</button>
                <button type="button" onClick={clearImage} className="h-10 px-4 rounded-md text-[13px] font-medium text-muted hover:bg-soft">Remove</button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 px-3 py-5 text-center">
            <div className="flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={triggerFileBrowser} className="h-11 px-4 rounded-lg border border-ink bg-white text-[14px] font-medium text-ink inline-flex items-center gap-2 hover:bg-paper">
                <Upload className="w-4 h-4" />Upload a photo
              </button>
              {isTouch && (
                <button type="button" onClick={triggerCamera} className="h-11 px-4 rounded-lg border border-line bg-white text-[14px] font-medium text-ink inline-flex items-center gap-2">
                  <Camera className="w-4 h-4" />Take a photo
                </button>
              )}
            </div>
            <p className="text-[12px] text-muted mt-1">Full length, standing straight, facing the camera.</p>
          </div>
        )}
      </div>
    </section>
  );

  // The Change the look choices: under the picture on a laptop, in a sheet from the bottom on a
  // phone or tablet (where the sheet also carries the Apply button).
  const lookChoices = (inSheet) => (
    <>
      <div className="flex gap-5 px-4 md:px-6 border-b border-line">
        {editTabs.map((t) => (
          <button key={t} type="button" onClick={() => setActiveTab(t)} disabled={busyNow}
            className={`py-2.5 text-[13.5px] font-medium border-b-2 -mb-px ${editTab === t ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{tabLabel[t]}</button>
        ))}
      </div>
      <div className="flex gap-2.5 px-4 md:px-6 py-3 overflow-x-auto no-scrollbar">
        {editTab === 'background'
          ? BACKGROUND_OPTIONS.map((bg) => (
            <button key={bg.id} type="button" onClick={() => setSelectedBg(bg.id)} disabled={busyNow} title={bg.name} className="shrink-0 w-[84px] text-left">
              <img src={thumb(bg.image, 320)} alt="" onError={(e) => { if (e.currentTarget.src !== bg.image) e.currentTarget.src = bg.image; }} className={`w-[84px] h-[104px] object-cover rounded-md ring-2 ${selectedBg === bg.id ? 'ring-ink' : 'ring-transparent'}`} />
              <span className="block mt-1 text-[12px] leading-tight text-muted line-clamp-2">{bg.name}</span>
            </button>
          ))
          : optionsFor.map((o) => (
            <button key={o.id} type="button" onClick={() => chooseFor(o.id)} disabled={busyNow} className="shrink-0 w-[84px] text-left">
              <img src={thumb(o.image, 320)} alt="" onError={(e) => { if (e.currentTarget.src !== o.image) e.currentTarget.src = o.image; }} className={`w-[84px] h-[84px] object-cover rounded-md ring-2 ${chosenFor === o.id ? 'ring-ink' : 'ring-transparent'}`} />
              <span className="block mt-1 text-[12px] leading-tight text-muted line-clamp-2">{o.name}</span>
            </button>
          ))}
      </div>
      {inSheet && (
        <div className="px-4 pb-4">
          {editTab === 'background' ? (
            selectedBg ? (
              <button type="button" onClick={() => { closeLook(); applyBackground(); }} disabled={busyNow}
                className="h-11 w-full rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:opacity-60">Apply background</button>
            ) : (
              <p className="h-11 grid place-items-center rounded-lg bg-paper text-[13px] text-muted">Tap a background above to try it</p>
            )
          ) : (
            <button type="button" onClick={() => { closeLook(); applyModification(); }} disabled={busyNow}
              className="h-11 w-full rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:opacity-60">{`Apply ${tabLabel[editTab].toLowerCase()}`}</button>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-white lg:bg-paper font-sans text-ink antialiased">
      <AppBar homeTo={homePath()} back={homePath()} links={B2B_LINKS} right={<HowItWorks page="fitting" />} />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto overscroll-y-contain lg:overflow-hidden">
        <aside className="lg:w-[360px] shrink-0 bg-white lg:border-r border-line lg:overflow-y-auto">
          <section className="px-5 py-4 border-b border-line flex items-center gap-3">
            <img src={thumb(drapedDressUrl, 320)} alt="" className="w-11 h-[60px] object-cover object-top rounded bg-soft shrink-0" />
            <div className="min-w-0">
              <p className="text-[12px] text-muted">Fitting</p>
              <p className="font-serif text-[19px] leading-tight line-clamp-2">{sourceGeneration.title || categoryLabel(sourceGeneration.category) || 'This look'}</p>
            </div>
          </section>
          {photoPanel}
          <div className="hidden lg:block">
            <ImageHistoryDock inline dock={dock} onPick={applyPhoto} currentPhotoId={dockPhotoId} onPickGarment={applyGarment} busy={busyNow} />
          </div>
        </aside>

        <main className="flex-1 min-w-0 min-h-[560px] lg:min-h-0 flex flex-col bg-paper">
          <div className="flex-1 min-h-0 flex items-center justify-center gap-3 p-4 md:p-6">
            <div className="relative h-full max-h-[72vh] lg:max-h-none aspect-[3/4] max-w-full rounded-lg overflow-hidden bg-[#ece4d8]">
              {tryonState === 'generated' ? (
                <div {...carouselSwipe} className="absolute inset-0">
                  <ResultReveal src={displayResultUrl} alt="Try-on" dim={isChangingBackground || isModifying} className="w-full h-full object-cover" />
                </div>
              ) : (
                <img src={drapedDressUrl} alt="The outfit" className={`w-full h-full object-cover ${tryonState === 'generating' ? 'opacity-40' : ''}`} />
              )}
              {busyNow && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/40">
                  <SafeLottie src={LOTTIE_FITTING} size={160} />
                  {tryonState === 'generating' && (
                    <div className="w-48 h-1 rounded-full bg-white/70 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                      <div className="h-full bg-ink transition-all duration-500" style={{ width: `${Math.max(4, progress)}%` }} />
                    </div>
                  )}
                  <span className="text-[13px] font-medium">{tryonState === 'generating' ? 'Fitting the outfit, about 30 seconds' : 'Applying the change'}</span>
                </div>
              )}
              {tryonState === 'generated' && displayResultUrl && !busyNow && (
                <button type="button" onClick={() => setZoomOpen(true)} aria-label="View full size"
                  className="absolute top-2 right-2 size-10 rounded-full bg-white/90 grid place-items-center shadow-sm text-ink hover:bg-white">
                  <Eye className="w-5 h-5" />
                </button>
              )}
              {!busyNow && (
                <span className="absolute left-3 bottom-3 rounded bg-white/90 px-2 py-1 text-[12px]">
                  {tryonState === 'generated' ? (carouselResults.length > 1 ? `Try-on ${currentSlideIndex + 1} of ${carouselResults.length}` : 'Try-on') : 'The outfit'}
                </span>
              )}
            </div>
            {tryonState === 'generated' && carouselResults.length > 1 && (
              <div className="hidden sm:flex flex-col gap-2 max-h-full overflow-y-auto no-scrollbar">
                {carouselResults.map((res, idx) => (
                  <div key={res.id} className="relative group shrink-0">
                    <button type="button" onClick={() => setCurrentSlideIndex(idx)} aria-label={`Show try-on ${idx + 1}`}>
                      <img src={res.resultImageUrl} alt="" className={`w-14 aspect-[3/4] object-cover rounded-md ring-2 ${currentSlideIndex === idx ? 'ring-ink' : 'ring-transparent opacity-70 hover:opacity-100'}`} />
                    </button>
                    <button type="button" onClick={(e) => handleCarouselDelete(e, res.id)} aria-label="Delete this try-on"
                      className="absolute -top-1.5 -right-1.5 size-5 grid place-items-center rounded-full bg-white text-ink shadow opacity-0 group-hover:opacity-100"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {tryonState === 'generated' && (
            <div className="hidden lg:block shrink-0 bg-white border-t border-line">
              {lookChoices(false)}
            </div>
          )}

          <div className="sticky bottom-0 shrink-0 bg-white border-t border-line px-4 md:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {actionError && <p role="alert" className="text-[13px] text-accent-dark mb-2">{actionError}</p>}
            {photoWithdrawn && <p role="status" className="text-[13px] text-ink mb-2">That photo was removed on another device. Add the customer photo again to carry on.</p>}
            {outfitWithdrawn && <p role="status" className="text-[13px] text-muted mb-2">This outfit was taken off the shop's list on another device. You can still try it on here.</p>}
            <div className="flex flex-wrap items-center gap-2.5">
              {tryonState === 'generated' ? (
                <>
                  {/* Phones and tablets: one button; the choices come up from the bottom. */}
                  <div className="lg:hidden flex w-full gap-2.5">
                    <button ref={lookBtnRef} type="button" onClick={() => setLookOpen(true)} disabled={busyNow} aria-haspopup="dialog" aria-expanded={lookOpen}
                      className="h-12 flex-1 rounded-lg bg-ink text-white text-[15px] font-medium flex items-center justify-center gap-2 disabled:opacity-60">
                      <Palette className="w-[18px] h-[18px]" /> {isChangingBackground || isModifying ? 'Applying the change\u2026' : 'Change the look'}
                    </button>
                    <button type="button" onClick={startGeneration} disabled={busyNow || !selectedImage} aria-label="Try on again"
                      className="h-12 w-12 shrink-0 rounded-lg border border-line grid place-items-center text-ink disabled:opacity-40">
                      <RefreshCw className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                  <div className="hidden lg:contents">
                  {editTab === 'background' ? (
                    <button type="button" onClick={applyBackground} disabled={!selectedBg || busyNow} className="h-11 px-5 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:bg-[#d9cfc2]">
                      {isChangingBackground ? 'Applying' : 'Apply background'}
                    </button>
                  ) : (
                    <button type="button" onClick={applyModification} disabled={busyNow} className="h-11 px-5 rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:bg-[#d9cfc2]">
                      {isModifying ? 'Applying' : `Apply ${tabLabel[editTab].toLowerCase()}`}
                    </button>
                  )}
                  <button type="button" onClick={startGeneration} disabled={busyNow || !selectedImage} className="h-11 px-5 rounded-lg border border-ink text-[14px] font-medium hover:bg-paper disabled:opacity-50">Try on again</button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={startGeneration} disabled={!selectedImage || tryonState === 'generating'}
                  className="h-11 px-6 w-full sm:w-auto rounded-lg bg-accent text-white text-[14px] font-medium hover:bg-accent-dark disabled:bg-[#d9cfc2]">
                  {tryonState === 'generating' ? 'Fitting' : 'Try it on'}
                </button>
              )}
              <span className={`text-[12.5px] text-muted sm:ml-auto ${tryonState === 'generated' ? 'hidden lg:inline' : ''}`}>
                {tryonState === 'generating' ? 'You can keep this page open while it works.' : !selectedImage ? 'Add the customer photo to start.' : 'About 30 seconds.'}
              </span>
            </div>
          </div>
        </main>
      </div>

      <LookSheet open={lookOpen} onClose={closeLook} hideFrom="lg:hidden">
        <h3 id="look-sheet-title" className="px-4 pt-1 pb-1 text-[14px] font-semibold">Change the look</h3>
        {lookChoices(true)}
      </LookSheet>
      <Lightbox open={zoomOpen} src={displayResultUrl || ''} alt="Try-on, full size" zoomable onClose={() => setZoomOpen(false)} />
      <VendorLimitModal isOpen={showVendorLimitModal} onClose={() => setShowVendorLimitModal(false)} userType={limitVariant} />
      <VendorUpgradeModal isOpen={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} userType="vendor" />

      {/* Phones and tablets: the same shared dock as the floating button and sheet. */}
      <div className="lg:hidden">
        <ImageHistoryDock dock={dock} onPick={applyPhoto} currentPhotoId={dockPhotoId} onPickGarment={applyGarment} busy={busyNow} />
      </div>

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
