import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { parseCards, salvageCards } from "@/lib/cards";
import { geminiKeys } from "@/lib/gemini";
import type { Card } from "@/lib/types";

export const maxDuration = 120;

const MAX_BYTES = 4 * 1024 * 1024;
const DEFAULT_MODEL = "gemini-3.6-flash";
/** Cards per call. The client asks for a deck in slices of this size. */
const MAX_BATCH = 40;

const INSTRUCTION =
  "Make flashcards from the attached document. Use only facts from the document. " +
  "Make each card test one idea. Keep the front short. Keep the back to one or two sentences. " +
  "Put the page number where the fact appears in the page field. Do not repeat cards.";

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
      page: {
        type: "string",
        description:
          "The number of the page this fact appears on, for example \"12\". " +
          "Use an empty string when the page cannot be told.",
      },
    },
    required: ["front", "back", "page"],
    propertyOrdering: ["front", "back", "page"],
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

/** The request text, including the cards already made so they are not repeated. */
function prompt(count: number, exclude: string[]): string {
  const base = `${INSTRUCTION}\n\nGenerate exactly ${count} flashcards.`;
  if (exclude.length === 0) return base;
  const existing = exclude.map((front) => `- ${front}`).join("\n");
  return (
    `${base}\n\nThis deck already has the cards below. Do not repeat them or ask the same thing ` +
    `in different words:\n${existing}`
  );
}

function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

const BUSY = /UNAVAILABLE|overloaded|high demand|\b50[03]\b/i;
const RATE = /429|RESOURCE_EXHAUSTED|quota|rate limit/i;

/** Turns a Gemini failure into the message and status the browser should see. */
function classify(error: unknown, fromBrowser: boolean): GenerateError {
  const message = messageOf(error);

  // A deleted or expired upload is reported as a permission error too, so it
  // is checked first: the key is fine, the PDF is gone.
  if (/permission to access the File|File .* (?:not exist|expired)|\b404\b/i.test(message)) {
    return new GenerateError("That PDF is no longer on Gemini. Choose the PDF again.", 400);
  }
  if (/API key|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/.test(message)) {
    return new GenerateError(
      fromBrowser
        ? "That Gemini API key was rejected. Check it and try again."
        : "The server's Gemini API key was rejected. Check GEMINI_API_KEY.",
      fromBrowser ? 401 : 502,
      true,
    );
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
    return new GenerateError("Gemini is rate limited right now. Wait a moment and try again.", 429, true);
  }
  return new GenerateError("Gemini could not make flashcards from that PDF. Please try again.", 502);
}

type Result = { cards: Card[]; partial: boolean };

/** The PDF itself, or the file already uploaded to Gemini. */
type PdfPart =
  | { inlineData: { mimeType: string; data: string } }
  | { fileData: { fileUri: string; mimeType: string } };

async function requestCards(
  apiKey: string,
  fromBrowser: boolean,
  model: string,
  pdf: PdfPart,
  count: number,
  exclude: string[],
): Promise<Result> {
  const ai = new GoogleGenAI({ apiKey });

  let attempt = 0;
  let thinking = true;

  while (true) {
    let text = "";
    try {
      // Streaming lets us keep the cards that arrived before a reply breaks off.
      const stream = await ai.models.generateContentStream({
        model,
        contents: [pdf, { text: prompt(count, exclude) }],
        config: {
          responseMimeType: "application/json",
          responseSchema,
          temperature: 0.4,
          maxOutputTokens: 32768,
          ...(thinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        },
      });

      for await (const chunk of stream) {
        text += chunk.text ?? "";
      }
    } catch (error) {
      const message = messageOf(error);
      console.error(`Gemini request failed (attempt ${attempt + 1}):`, message);

      const kept = salvageCards(text);
      if (kept.length > 0) {
        console.warn(`Gemini stopped early; keeping the ${kept.length} cards it had already written.`);
        return { cards: kept, partial: true };
      }

      if (thinking && /INVALID_ARGUMENT/i.test(message) && /thinking/i.test(message)) {
        thinking = false;
        continue;
      }
      // A busy or rate-limited Gemini usually clears in a few seconds, so the
      // same cards are asked for again before the browser sees an error.
      const rateLimited = RATE.test(message);
      if (rateLimited || BUSY.test(message)) {
        const waits = rateLimited ? [2000, 6000] : [1500];
        if (attempt < waits.length) {
          const wait = waits[attempt];
          attempt += 1;
          console.warn(`Gemini was busy or rate limited; retrying in ${wait / 1000}s.`);
          await new Promise((resolve) => setTimeout(resolve, wait));
          continue;
        }
        if (!rateLimited) {
          throw new GenerateError("Gemini is busy right now. Please try again in a moment.", 503, true);
        }
      }
      throw classify(error, fromBrowser);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }

    if (parsed !== undefined) {
      try {
        return { cards: parseCards(parsed), partial: false };
      } catch (error) {
        // The list came back short or empty; the salvage pass below may still
        // find whole cards, and its error message is the useful one.
        const kept = salvageCards(text);
        if (kept.length > 0) return { cards: kept, partial: true };
        throw new GenerateError(messageOf(error), 502);
      }
    }

    const kept = salvageCards(text);
    if (kept.length > 0) {
      console.warn(`Gemini's reply was cut short; keeping the ${kept.length} complete cards.`);
      return { cards: kept, partial: true };
    }

    throw new GenerateError("Gemini returned text that was not valid JSON. Please try again.", 502);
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

  // The browser sends the PDF once to /api/pdf, then points every batch at it.
  const fileUri = String(form.get("fileUri") ?? "").trim();
  let pdf: PdfPart;

  if (fileUri) {
    if (!/^https:\/\/generativelanguage\.googleapis\.com\/v1(?:beta)?\/files\/[A-Za-z0-9_-]+$/.test(fileUri)) {
      return fail("The uploaded PDF could not be read. Choose the PDF again.", 400);
    }
    pdf = { fileData: { fileUri, mimeType: "application/pdf" } };
  } else {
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

    pdf = {
      inlineData: {
        mimeType: "application/pdf",
        data: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
    };
  }

  const requested = Number(form.get("count") ?? 20);
  const count =
    Number.isFinite(requested) && requested > 0
      ? Math.min(MAX_BATCH, Math.round(requested))
      : Math.min(MAX_BATCH, 20);

  // Fronts of the cards this deck already holds, so a later call does not repeat them.
  const excludeRaw = form.get("exclude");
  let exclude: string[] = [];
  if (typeof excludeRaw === "string" && excludeRaw.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(excludeRaw);
    } catch {
      return fail("The list of cards already made could not be read.", 400);
    }
    if (!Array.isArray(parsed)) {
      return fail("The list of cards already made could not be read.", 400);
    }
    exclude = parsed
      .filter((value): value is string => typeof value === "string" && value.trim() !== "")
      .slice(0, 500)
      .map((value) => value.trim().slice(0, 300));
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  for (let index = 0; index < keys.length; index += 1) {
    try {
      const result = await requestCards(keys[index], !!browserKey, model, pdf, count, exclude);
      return Response.json({ cards: result.cards.slice(0, count), partial: result.partial });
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
