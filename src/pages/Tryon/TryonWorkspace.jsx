import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
const SilkCanvas = lazy(() => import('../../components/ui/SilkCanvas'));
import { thumb } from '../../utils/thumb';
import { API_URL } from '../../config';
import { Upload, Check, RefreshCw, X, Camera } from 'lucide-react';
import { newClientRequestId, recoverGeneration, userFacingMessage, userFacingError } from '../../utils/generationRecovery';
import { toUploadableJpeg, uploadSelfie, shrinkPicked, smallPreview } from '../../utils/imageUpload';

// Stop holding a socket the network has given up on; the result is then collected by polling.
const GENERATION_REQUEST_TIMEOUT_MS = 120000;

import { useNavigate } from 'react-router-dom';
import SafeLottie, { LOTTIE_GENERATING } from '../../components/ui/SafeLottie';
import { ResultReveal } from '../../components/ui/motionKit';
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
const imgSaree = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=120&h=120&q=80";
const imgKurti = "https://images.unsplash.com/photo-1608748010899-18f300247112?auto=format&fit=crop&w=120&h=120&q=80";
const imgLehenga = "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=120&h=120&q=80";
const imgBlouse = "https://images.unsplash.com/photo-1621184455862-c163dfb30e0f?auto=format&fit=crop&w=120&h=120&q=80";
const imgDress = "https://images.unsplash.com/photo-1595959183075-c1d09e7e951c?auto=format&fit=crop&w=120&h=120&q=80";

// Models -- the first two real saree default models, which DEFAULT_MODELS_BY_CATEGORY uses.
// Only reached as fallbacks, but one of them is the human image a generation falls back to,
// so it has to be a real picture of a person.
const imgModelClassicStudio = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/41.jpeg";
const imgModelHeritageCourt = "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/42.jpeg";

// Shown in the preview when no model image is available.
const imgSilhouetteIcon = imgModelClassicStudio;

// A draped saree result, for the two places that showed a localhost one.
const imgDrapedSaree = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&h=800&q=80";

// Backdrops (the same images their fallbacks already used)
const imgBackdropClassic = "https://images.unsplash.com/photo-1518156677180-95a2893f3e9f?auto=format&fit=crop&w=150&h=150&q=80";
const imgBackdropHeritage = "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=150&h=150&q=80";

// Samples moved to SampleWorkspaceModal.jsx

// Fallbacks for Unsplash
const FALLBACK_SAREE_ICON = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=120&h=120&q=80";
const FALLBACK_KURTI_ICON = "https://images.unsplash.com/photo-1608748010899-18f300247112?auto=format&fit=crop&w=120&h=120&q=80";
const FALLBACK_LEHENGA_ICON = "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=120&h=120&q=80";
const FALLBACK_BLOUSE_ICON = "https://images.unsplash.com/photo-1621184455862-c163dfb30e0f?auto=format&fit=crop&w=120&h=120&q=80";
const FALLBACK_DRESS_ICON = "https://images.unsplash.com/photo-1595959183075-c1d09e7e951c?auto=format&fit=crop&w=120&h=120&q=80";

const FALLBACK_SAMPLE_1 = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=400&q=80";
const FALLBACK_SAMPLE_2 = "https://images.unsplash.com/photo-1608748010899-18f300247112?auto=format&fit=crop&w=400&q=80";
const FALLBACK_SAMPLE_3 = "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=400&q=80";

// Personal user photo shortcuts (without garment flow)
const FALLBACK_USER_1 = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80";
const FALLBACK_USER_2 = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80";
const FALLBACK_USER_3 = "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80";

// Draped Models map for results
const DRAPED_RESULT_MAP = {
  "SAREE": {
    "Classic Studio": imgDrapedSaree,
    "Heritage Court": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&h=800&q=80"
  },
  "KURTI": {
    "Classic Studio": "https://images.unsplash.com/photo-1608748010899-18f300247112?auto=format&fit=crop&w=600&h=800&q=80",
    "Heritage Court": "https://images.unsplash.com/photo-1583391733958-d25e07fac200?auto=format&fit=crop&w=600&h=800&q=80"
  },
  "LEHENGA": {
    "Classic Studio": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=600&h=800&q=80",
    "Heritage Court": "https://images.unsplash.com/photo-1595959183075-c1d09e7e951c?auto=format&fit=crop&w=600&h=800&q=80"
  },
  "BLOUSE": {
    "Classic Studio": "https://images.unsplash.com/photo-1621184455862-c163dfb30e0f?auto=format&fit=crop&w=600&h=800&q=80",
    "Heritage Court": "https://images.unsplash.com/photo-1597983073492-ae23722e6db4?auto=format&fit=crop&w=600&h=800&q=80"
  },
  "DRESS": {
    "Classic Studio": "https://images.unsplash.com/photo-1595959183075-c1d09e7e951c?auto=format&fit=crop&w=600&h=800&q=80",
    "Heritage Court": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=600&h=800&q=80"
  }
};

// Catalog dresses data for "Without Garment" Step 2
const CATALOG_DRESSES = {
  "SAREE": [
    { id: "s1", name: "Banarasi Silk Saree", img: imgSaree, fallback: FALLBACK_SAREE_ICON, draped: imgDrapedSaree },
    { id: "s2", name: "Kanjeevaram Gold Saree", img: FALLBACK_SAMPLE_1, fallback: FALLBACK_SAMPLE_1, draped: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&h=800&q=80" },
    { id: "s3", name: "Brocade Royal Saree", img: FALLBACK_SAREE_ICON, fallback: FALLBACK_SAREE_ICON, draped: "https://images.unsplash.com/photo-1583391733958-d25e07fac200?auto=format&fit=crop&w=600&h=800&q=80" }
  ],
  "KURTI": [
    { id: "k1", name: "Cotton Chikankari Kurti", img: imgKurti, fallback: FALLBACK_KURTI_ICON, draped: "https://images.unsplash.com/photo-1608748010899-18f300247112?auto=format&fit=crop&w=600&h=800&q=80" },
    { id: "k2", name: "Indigo Blockprint Kurti", img: FALLBACK_SAMPLE_2, fallback: FALLBACK_SAMPLE_2, draped: "https://images.unsplash.com/photo-1583391733958-d25e07fac200?auto=format&fit=crop&w=600&h=800&q=80" }
  ],
  "LEHENGA": [
    { id: "l1", name: "Velvet Bridal Lehenga", img: imgLehenga, fallback: FALLBACK_LEHENGA_ICON, draped: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=600&h=800&q=80" },
    { id: "l2", name: "Pastel Organza Lehenga", img: FALLBACK_SAMPLE_3, fallback: FALLBACK_SAMPLE_3, draped: "https://images.unsplash.com/photo-1595959183075-c1d09e7e951c?auto=format&fit=crop&w=600&h=800&q=80" }
  ],
  "BLOUSE": [
    { id: "b1", name: "Chanderi Silk Blouse", img: imgBlouse, fallback: FALLBACK_BLOUSE_ICON, draped: "https://images.unsplash.com/photo-1621184455862-c163dfb30e0f?auto=format&fit=crop&w=600&h=800&q=80" }
  ],
  "DRESS": [
    { id: "d1", name: "Floral Georgette Dress", img: imgDress, fallback: FALLBACK_DRESS_ICON, draped: "https://images.unsplash.com/photo-1595959183075-c1d09e7e951c?auto=format&fit=crop&w=600&h=800&q=80" }
  ]
};

const BLOUSE_COLORS = [
  { id: 1, hex: "#3d0a11", name: "Burgundy Velvet" },
  { id: 2, hex: "#d4af37", name: "Tuscan Gold" },
  { id: 3, hex: "#1a1410", name: "Midnight Black" },
  { id: 4, hex: "#2d3e40", name: "Deep Teal" },
  { id: 5, hex: "#e2d2b3", name: "Vanilla Linen" }
];

const BACKDROPS = [
  { id: 1, image: imgBackdropClassic, fallback: "https://images.unsplash.com/photo-1518156677180-95a2893f3e9f?auto=format&fit=crop&w=150&h=150&q=80", name: "Classic Studio" },
  { id: 2, image: imgBackdropHeritage, fallback: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=150&h=150&q=80", name: "Heritage Court" }
];

const DEFAULT_MODELS_BY_CATEGORY = {
  "SAREE": [
    { name: "Model 1", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/41.jpeg" },
    { name: "Model 2", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/42.jpeg" },
    { name: "Model 3", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/43.jpeg" },
    { name: "Model 4", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/44.jpeg" }
  ],
  "LEHANGA": [
    {
      name: "Model 1",
      img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga1_default.png",
      images: {
        default: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga1_default.png",
        style_1: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga1_duppat.png",
        style_2: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga1_default.png"
      }
    },
    {
      name: "Model 2",
      img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga2_default.png",
      images: {
        default: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga2_default.png",
        style_1: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga2_duppat.png",
        style_2: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga2_default.png"
      }
    },
    {
      name: "Model 3",
      img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga3_default.png",
      images: {
        default: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga3_default.png",
        style_1: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga3_duppa.png",
        style_2: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga3_default.png"
      }
    },
    {
      name: "Model 4",
      img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga4_default.png",
      images: {
        default: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga4_default.png",
        style_1: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga4_duppata.png",
        style_2: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/lehanga/lehanga4_default.png"
      }
    }
  ],
  "ANARKALI": [
    { name: "Model 1", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/anarkali/ChatGPT%20Image%20Aug%2020,%202026,%2005_55_11%20PM.png" },
    { name: "Model 2", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/anarkali/ChatGPT%20Image%20Aug%2020,%202026,%2005_55_23%20PM.png" },
    { name: "Model 3", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/anarkali/ChatGPT%20Image%20Aug%2020,%202026,%2005_55_52%20PM.png" },
    { name: "Model 4", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/anarkali/ChatGPT%20Image%20Aug%2020,%202026,%2005_56_15%20PM.png" }
  ],
  "KURTHI": [
    { name: "Model 1", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/kurti/kurti1.jpg" },
    { name: "Model 2", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/kurti/kurti2.jpg" },
    { name: "Model 3", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/kurti/kurti3.jpg" },
    { name: "Model 4", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/kurti/kurti4.jpg" }
  ],
  "SHARARA": [
    { name: "Model 1", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/sharara/shrara1.jpg" },
    { name: "Model 2", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/sharara/shrara2.jpg" },
    { name: "Model 3", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/sharara/shrara3.jpg" },
    { name: "Model 4", img: "https://gsriztjnocjwgqkaxhhz.supabase.co/storage/v1/object/public/tryon-fits/default%20models/sharara/sharara4.jpg" }
  ]
};

export default function TryonWorkspace({ onExit }) {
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

  // Workspace Mode ('with_garment' is now default since 'with_catalog' is disabled)
  const [workspaceMode, setWorkspaceMode] = useState('with_garment');

  // Workspace configuration states
  const [category, setCategory] = useState("SAREE");

  // Selection references for BOTH flows
  const [selectedImage, setSelectedImage] = useState(null); // portrait image for without_garment
  const [selectedFile, setSelectedFile] = useState(null); // portrait file for without_garment
  const [garmentUploads, setGarmentUploads] = useState({}); // multi-slot state for with_garment
  const [selectedDupattaStyle, setSelectedDupattaStyle] = useState(null);
  const [currentGenerationId, setCurrentGenerationId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const [selectedModel, setSelectedModel] = useState(null); // model selection
  const [selectedCatalogDress, setSelectedCatalogDress] = useState(null); // catalog dress selection

  // Dynamic Data
  const [defaultModels, setDefaultModels] = useState([]);
  const [catalogDressesData, setCatalogDressesData] = useState({});
  const [resultImageUrl, setResultImageUrl] = useState(null);
  const [showGuestSaveModal, setShowGuestSaveModal] = useState(false);

  // Try-on generation state ('initial', 'generating', 'generated')
  const [tryonState, setTryonState] = useState('initial');
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState(0);

  // Two-Step Flow State
  const [isPersonalizing, setIsPersonalizing] = useState(false);
  const [phase1Result, setPhase1Result] = useState(null);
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

  // Customization states
  const [selectedBlouse, setSelectedBlouse] = useState(BLOUSE_COLORS[0]);
  const [selectedBackdrop, setSelectedBackdrop] = useState(BACKDROPS[0]);

  const fileInputRef = useRef(null);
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

  // The model photo, made small when picked (see shrinkPicked); the old preview is let go.
  const acceptHumanFile = async (picked) => {
    const file = await shrinkPicked(picked);
    const url = URL.createObjectURL(file);
    setSelectedImage(prev => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
    setSelectedFile(file);
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) acceptHumanFile(e.target.files[0]);
  };

  const handleHumanDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) acceptHumanFile(e.dataTransfer.files[0]);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const triggerFileBrowser = () => {
    fileInputRef.current?.click();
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
    setProgress(0); setProgressStage(0);
    const interval = setInterval(() => {
      setProgress((prev) => {
        const next = prev + Math.floor(Math.random() * 8) + 2;
        const bounded = next > 95 ? 95 : next;
        if (bounded < 35) setProgressStage(0); else if (bounded < 70) setProgressStage(1); else setProgressStage(2);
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

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto overscroll-y-contain md:overflow-hidden">
        {/* Settings */}
        <aside className="md:w-[380px] shrink-0 bg-white md:border-r border-line md:flex md:flex-col md:min-h-0">
          <div className="md:flex-1 md:min-h-0 md:overflow-y-auto">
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
            <div className={`grid gap-2.5 ${activeSlots.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {activeSlots.map(renderSlot)}
            </div>
            <p className="text-[12px] text-muted mt-2.5 leading-relaxed">
              {category === 'SAREE'
                ? 'A flat-lay or mannequin photo of the whole saree. Add close-ups of the pallu and the border for finer detail. Without a blouse photo, the blouse in the saree photo is used.'
                : `Flat-lay or mannequin photos of the stitched ${categoryLabel(category).toLowerCase()}, one part in each box.`}
            </p>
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

          <section className="px-5 py-4 md:pb-6">
            <h3 className="text-[13px] font-semibold mb-2.5">Model</h3>
            <div className="grid grid-cols-4 gap-2">
              {models.map((model) => {
                const on = selectedModel === model.name;
                return (
                  <button key={model.name} type="button" onClick={() => { setSelectedModel(model.name); setResultImageUrl(null); setTryonState('initial'); }}
                    className="text-left" aria-pressed={on}>
                    <img src={thumb(model.img, 320)} alt={model.name} onError={(e) => { e.target.style.visibility = 'hidden'; }}
                      className={`w-full aspect-[3/4] object-cover rounded-md ring-2 transition-all ${on ? 'ring-ink' : 'ring-transparent opacity-80 hover:opacity-100'}`} />
                    <span className={`block mt-1 text-[11.5px] leading-tight truncate ${on ? 'text-ink' : 'text-muted'}`}>{model.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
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
              {stageImage && tryonState !== 'generated' && (
                <motion.img key={stageImage} src={stageImage} alt="Selected model"
                  initial={{ opacity: 0 }} animate={{ opacity: tryonState === 'generating' ? 0.35 : 1 }} transition={{ duration: 0.4 }}
                  className="w-full h-full object-cover" />
              )}
              {tryonState === 'generating' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <div className="absolute inset-0 opacity-80"><Suspense fallback={null}><SilkCanvas /></Suspense></div>
                  <div className="absolute inset-0 bg-white/25" />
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
