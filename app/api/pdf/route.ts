import { GoogleGenAI } from "@google/genai";
import { geminiKeys } from "@/lib/gemini";

export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;

function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** The key saved in the browser wins; server env keys are only a fallback. */
function keysFor(request: Request) {
  const browserKey = (request.headers.get("x-gemini-key") ?? "").trim();
  return { keys: browserKey ? [browserKey] : geminiKeys(), fromBrowser: !!browserKey };
}

function classify(error: unknown, fromBrowser: boolean) {
  const message = messageOf(error);

  if (/API key|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/.test(message)) {
    return {
      message: fromBrowser
        ? "That Gemini API key was rejected. Check it and try again."
        : "The server's Gemini API key was rejected. Check GEMINI_API_KEY.",
      status: fromBrowser ? 401 : 502,
      nextKey: true,
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
    return {
      message: "Gemini is rate limited right now. Wait a moment and try again.",
      status: 429,
      nextKey: true,
    };
  }
  return {
    message: "The PDF could not be sent to Gemini. Please try again.",
    status: 502,
    nextKey: false,
  };
}

/** Sends the PDF to Gemini once, so each card batch can point at it. */
export async function POST(request: Request) {
  const { keys, fromBrowser } = keysFor(request);
  if (keys.length === 0) return fail("Add your Gemini API key first.", 401);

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
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return fail("That file is not a PDF. Please choose a PDF file.", 415);
  }
  if (file.size > MAX_BYTES) {
    return fail("That PDF is too large. The limit is 4 MB.", 413);
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  for (let index = 0; index < keys.length; index += 1) {
    try {
      const ai = new GoogleGenAI({ apiKey: keys[index] });
      const uploaded = await ai.files.upload({
        file: new Blob([bytes], { type: "application/pdf" }),
        config: { mimeType: "application/pdf", displayName: file.name.slice(0, 100) },
      });

      if (!uploaded.uri || !uploaded.name) {
        throw new Error("Gemini did not return the uploaded file.");
      }

      return Response.json({
        name: uploaded.name,
        uri: uploaded.uri,
        mimeType: uploaded.mimeType ?? "application/pdf",
        expiresAt: uploaded.expirationTime ?? null,
      });
    } catch (error) {
      const known = classify(error, fromBrowser);
      const isLastKey = index === keys.length - 1;
      if (known.nextKey && !isLastKey) {
        console.warn(`Gemini key #${index + 1} failed on upload, trying the fallback key.`);
        continue;
      }
      return fail(known.message, known.status);
    }
  }

  return fail("The PDF could not be sent to Gemini. Please try again.", 502);
}

/** Removes the uploaded PDF once the deck is made. */
export async function DELETE(request: Request) {
  const name = new URL(request.url).searchParams.get("name") ?? "";
  if (!/^files\/[A-Za-z0-9_-]+$/.test(name)) {
    return fail("That uploaded file name is not valid.", 400);
  }

  const { keys } = keysFor(request);
  if (keys.length === 0) return fail("Add your Gemini API key first.", 401);

  for (const key of keys) {
    try {
      const ai = new GoogleGenAI({ apiKey: key });
      await ai.files.delete({ name });
      return new Response(null, { status: 204 });
    } catch {
      // A file that is already gone needs no second try.
    }
  }

  return fail("The uploaded PDF could not be removed.", 502);
}
