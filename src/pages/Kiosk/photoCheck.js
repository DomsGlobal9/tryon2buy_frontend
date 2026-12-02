/**
 * Is this a photo worth spending a try-on on? Checked on the screen, before anything is uploaded or
 * paid for. Each check is forgiving: anything that cannot run (no WebGL, the model did not load in
 * time) lets the photo through rather than blocking a shopper on our problem.
 */

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let posePromise = null;
/** Started as soon as the camera opens, so it is usually ready by the time the photo is taken. */
export function warmUpPeopleCheck() {
  if (!posePromise) {
    posePromise = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const files = await FilesetResolver.forVisionTasks(WASM);
      return PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
        runningMode: 'IMAGE',
        numPoses: 3,
        minPoseDetectionConfidence: 0.5,
      });
    })().catch(() => null);
  }
  return posePromise;
}

/** Average brightness 0..255 of a canvas, sampled on a small grid. */
function brightness(canvas) {
  const w = 64, h = Math.max(1, Math.round((canvas.height / canvas.width) * 64));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return sum / (d.length / 4);
}

const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

/**
 * @param {HTMLCanvasElement} canvas the captured photo
 * @returns {Promise<{ ok: true } | { ok: false, title: string, line: string }>}
 */
export async function checkPhoto(canvas) {
  const b = brightness(canvas);
  if (b < 45) return { ok: false, title: 'A little too dark', line: 'Step closer to the light and try again.' };
  if (b > 235) return { ok: false, title: 'Too bright', line: 'Step out of the direct light and try again.' };

  const pose = await withTimeout(warmUpPeopleCheck(), 4000);
  if (!pose) return { ok: true };
  let found;
  try { found = pose.detect(canvas)?.landmarks ?? null; } catch { return { ok: true }; }
  if (!found) return { ok: true };
  if (found.length === 0) return { ok: false, title: "We couldn't see you", line: 'Stand inside the outline, facing the screen.' };
  if (found.length > 1) return { ok: false, title: 'One person at a time', line: 'Ask your friends to step aside for the photo.' };
  // Landmarks 0 (nose) and 27/28 (ankles): head to toe should both be in the picture.
  const p = found[0];
  const seen = (i) => p[i] && p[i].visibility !== undefined ? p[i].visibility > 0.35 && p[i].y > 0 && p[i].y < 1.02 : !!p[i];
  if (!seen(0)) return { ok: false, title: "We couldn't see your face", line: 'Look at the screen and keep your head inside the outline.' };
  if (!seen(27) && !seen(28)) return { ok: false, title: 'Step back a little', line: 'Head to toe should fit inside the outline.' };
  return { ok: true };
}
