/** Ordered list of API keys to try: GEMINI_API_KEY first, then the fallback. */
export function geminiKeys(): string[] {
  const raw = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2]
    .filter((value): value is string => !!value)
    .join(",");

  return [...new Set(raw.split(",").map((key) => key.trim()).filter(Boolean))];
}
