import { GoogleGenAI } from "@google/genai";
import { isAuthed } from "@/lib/auth";
import { parseCards } from "@/lib/cards";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;
const DEFAULT_MODEL = "gemini-3.8-flash";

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

function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  if (!(await isAuthed())) {
    return fail("Please sign in first.", 401);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fail("GEMINI_API_KEY is not set on the server.", 500);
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

  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: [
        { inlineData: { mimeType: "application/pdf", data: base64 } },
        { text: `${INSTRUCTION}\n\nGenerate exactly ${count} flashcards.` },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema,
        temperature: 0.4,
        maxOutputTokens: 8192,
      },
    });

    let parsed: unknown;
    try {
      parsed = JSON.parse(response.text ?? "");
    } catch {
      return fail("Gemini returned text that was not valid JSON. Please try again.", 502);
    }

    let cards;
    try {
      cards = parseCards(parsed);
    } catch (error) {
      return fail(
        error instanceof Error ? error.message : "The flashcards could not be validated.",
        502,
      );
    }

    return Response.json({ cards: cards.slice(0, count) });
  } catch (error) {
    console.error("Gemini request failed:", error);

    const message = error instanceof Error ? error.message : "";
    if (message.includes("API key") || message.includes("PERMISSION_DENIED") || message.includes("401")) {
      return fail("The server's Gemini API key was rejected. Check GEMINI_API_KEY.", 502);
    }
    if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
      return fail("Gemini is rate limited right now. Wait a moment and try again.", 429);
    }
    return fail("Gemini could not make flashcards from that PDF. Please try again.", 502);
  }
}
