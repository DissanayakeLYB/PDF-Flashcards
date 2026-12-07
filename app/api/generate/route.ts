import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { parseCards } from "@/lib/cards";
import { geminiKeys } from "@/lib/gemini";
import type { Card } from "@/lib/types";

export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;
const DEFAULT_MODEL = "gemini-3.6-flash";

const INSTRUCTION =
  "Make flashcards from the attached document. Use only facts from the document. " +
  "Make each card test one idea. Keep the front short. Keep the back to one or two sentences. " +
  "Do not repeat cards.";

const responseSchema = {
  type: "array",
  items: {
    type: "object",
    properties: {
      front: {
        type: "string",
        description: "A short question or term.",
      },
      back: {
        type: "string",
        description: "A short, correct answer of one or two sentences.",
      },
    },
    required: ["front", "back"],
    propertyOrdering: ["front", "back"],
  },
};

class GenerateError extends Error {
  status: number;
  nextKey: boolean;

  constructor(message: string, status: number, nextKey = false) {
    super(message);
    this.status = status;
    this.nextKey = nextKey;
  }
}

function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

async function requestCards(
  apiKey: string,
  fromBrowser: boolean,
  model: string,
  pdfBase64: string,
  count: number,
): Promise<Card[]> {
  const ai = new GoogleGenAI({ apiKey });

  let text = "";
  let attempt = 0;
  let thinking = true;

  while (true) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          { inlineData: { mimeType: "application/pdf", data: pdfBase64 } },
          { text: `${INSTRUCTION}\n\nGenerate exactly ${count} flashcards.` },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema,
          temperature: 0.4,
          maxOutputTokens: 8192,
          ...(thinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        },
      });
      text = response.text ?? "";
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Gemini request failed (attempt ${attempt + 1}):`, message);

      if (thinking && /INVALID_ARGUMENT/i.test(message) && /thinking/i.test(message)) {
        thinking = false;
        continue;
      }
      if (/UNAVAILABLE|overloaded|high demand|\b50[03]\b/i.test(message)) {
        if (attempt < 1) {
          attempt += 1;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          continue;
        }
        throw new GenerateError("Gemini is busy right now. Please try again in a moment.", 503, true);
      }
      if (/API key|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/.test(message)) {
        throw new GenerateError(
          fromBrowser
            ? "That Gemini API key was rejected. Check it and try again."
            : "The server's Gemini API key was rejected. Check GEMINI_API_KEY.",
          fromBrowser ? 401 : 502,
          true,
        );
      }
      if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
        throw new GenerateError("Gemini is rate limited right now. Wait a moment and try again.", 429, true);
      }
      throw new GenerateError("Gemini could not make flashcards from that PDF. Please try again.", 502);
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GenerateError("Gemini returned text that was not valid JSON. Please try again.", 502);
  }

  try {
    return parseCards(parsed);
  } catch (error) {
    throw new GenerateError(
      error instanceof Error ? error.message : "The flashcards could not be validated.",
      502,
    );
  }
}

export async function POST(request: Request) {
  // The key saved in the browser wins; server env keys are only a fallback.
  const browserKey = (request.headers.get("x-gemini-key") ?? "").trim();
  const keys = browserKey ? [browserKey] : geminiKeys();
  if (keys.length === 0) {
    return fail("Add your Gemini API key first.", 401);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload could not be read. Try again.", 400);
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return fail("Choose a PDF file first.", 400);
  }

  const looksLikePdf =
    file.type === "application/pdf" ||
    (file.type === "" && file.name.toLowerCase().endsWith(".pdf"));
  if (!looksLikePdf || !file.name.toLowerCase().endsWith(".pdf")) {
    return fail("That file is not a PDF. Please choose a PDF file.", 415);
  }

  if (file.size > MAX_BYTES) {
    return fail("That PDF is too large. The limit is 4 MB.", 413);
  }

  const requested = Number(form.get("count") ?? 20);
  const count = Number.isFinite(requested)
    ? Math.min(50, Math.max(5, Math.round(requested)))
    : 20;

  const pdfBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  for (let index = 0; index < keys.length; index += 1) {
    try {
      const cards = await requestCards(keys[index], !!browserKey, model, pdfBase64, count);
      return Response.json({ cards: cards.slice(0, count) });
    } catch (error) {
      const known = error instanceof GenerateError ? error : null;
      const isLastKey = index === keys.length - 1;
      if (known?.nextKey && !isLastKey) {
        console.warn(`Gemini key #${index + 1} failed, trying the fallback key.`);
        continue;
      }
      return fail(
        known?.message ?? "Gemini could not make flashcards from that PDF. Please try again.",
        known?.status ?? 502,
      );
    }
  }

  return fail("Gemini could not make flashcards from that PDF. Please try again.", 502);
}
