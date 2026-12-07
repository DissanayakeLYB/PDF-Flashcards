const KEY = "pdf-flashcards.gemini-key.v1";

/** The user's own Gemini key, kept only in this browser. */
export function loadApiKey(): string {
  try {
    return window.localStorage.getItem(KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function saveApiKey(key: string): void {
  try {
    window.localStorage.setItem(KEY, key.trim());
  } catch {
    // Storage can be blocked; the app still works for this session.
  }
}

export function clearApiKey(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Ignore blocked storage.
  }
}
