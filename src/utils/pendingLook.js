// A guest's finished look, kept while they create an account so it can be saved to their new
// library when they come back to the workspace. It used to live only in the page's memory, so the
// sign-up page threw it away.
const KEY = 'pending_guest_look';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function keepGuestLook({ generationId, resultImageUrl, category }) {
  if (!generationId || !resultImageUrl) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ generationId, resultImageUrl, category, at: Date.now() }));
  } catch { /* private window: nothing to keep */ }
}

/** The kept look, removed as it is read; null when there is none or it is too old. */
export function takeGuestLook() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const look = JSON.parse(raw);
    if (!look?.generationId || !look?.resultImageUrl || Date.now() - (look.at || 0) > MAX_AGE_MS) return null;
    return look;
  } catch {
    return null;
  }
}
