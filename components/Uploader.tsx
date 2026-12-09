"use client";

import { useEffect, useRef, useState } from "react";
import type { Card } from "@/lib/types";

const MAX_BYTES = 4 * 1024 * 1024;
/** Cards asked for per request, so a long deck finishes in several short calls. */
const BATCH = 25;
const keyOf = (front: string) => front.toLowerCase().replace(/\s+/g, " ").trim();

type Props = {
  apiKey: string;
  onEditKey: () => void;
  onGenerated: (cards: Card[], fileName: string, partial: boolean) => void;
  /** Fronts the deck already holds, when this run adds to an existing deck. */
  excludeFronts?: string[];
  title?: string;
  description?: string;
};

export default function Uploader({
  apiKey,
  onEditKey,
  onGenerated,
  excludeFronts,
  title = "New deck",
  description = "One PDF in, a deck of flashcards out.",
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyProblem, setKeyProblem] = useState(false);
  const [made, setMade] = useState(0);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const inFlight = useRef<AbortController | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  // Leaving the screen mid-run must not keep requesting cards.
  useEffect(() => () => inFlight.current?.abort(), []);

  // On a phone the progress and its Cancel button sit below the fold.
  useEffect(() => {
    if (busy) progressRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [busy]);

  function choose(next: File | null) {
    setError(null);
    setKeyProblem(false);
    if (!next) return;
    const isPdf = next.type === "application/pdf" || next.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("That file is not a PDF. Please choose a PDF file.");
      return;
    }
    if (next.size > MAX_BYTES) {
      setError("That PDF is too large. The limit is 4 MB.");
      return;
    }
    setFile(next);
  }

  function cancel() {
    cancelled.current = true;
    inFlight.current?.abort();
  }

  async function generate() {
    if (!file || busy) return;
    const pdf = file;
    cancelled.current = false;
    setBusy(true);
    setError(null);
    setKeyProblem(false);
    setMade(0);

    const total = count;
    const cards: Card[] = [];
    // A card the deck already has must not come back, so its front is in `seen`.
    const seen = new Set<string>((excludeFronts ?? []).map(keyOf));
    let problem: { message: string; keyProblem: boolean } | null = null;

    /** Sends the PDF to Gemini once; every batch then points at the upload. */
    async function uploadPdf(): Promise<{ uri: string; name: string }> {
      for (let attempt = 0; ; attempt += 1) {
        const body = new FormData();
        body.append("file", pdf);
        const response = await fetch("/api/pdf", {
          method: "POST",
          headers: { "x-gemini-key": apiKey },
          body,
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if ((response.status === 429 || response.status === 503) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 2000 : 5000));
            continue;
          }
          throw Object.assign(
            new Error(data.error ?? "The PDF could not be sent to Gemini. Please try again."),
            { keyProblem: response.status === 401 || response.status === 429 },
          );
        }

        if (typeof data.uri !== "string" || typeof data.name !== "string") {
          throw new Error("Gemini did not return the uploaded PDF. Please try again.");
        }
        return { uri: data.uri, name: data.name };
      }
    }

    /** The uploaded copy is only needed while the deck is being made. */
    function releasePdf(name: string) {
      void fetch(`/api/pdf?name=${encodeURIComponent(name)}`, {
        method: "DELETE",
        headers: { "x-gemini-key": apiKey },
      }).catch(() => {});
    }

    setUploading(true);
    let source: { uri: string; name: string };
    try {
      source = await uploadPdf();
    } catch (error) {
      setUploading(false);
      setBusy(false);
      if (cancelled.current) return;
      const known = error as { message?: string; keyProblem?: boolean };
      setKeyProblem(known.keyProblem === true);
      setError(known.message ?? "The PDF could not be sent to Gemini. Please try again.");
      return;
    }
    setUploading(false);

    /** Asks for one slice, and asks again when Gemini is busy or rate limited. */
    async function askForCards(wanted: number): Promise<Response> {
      for (let attempt = 0; ; attempt += 1) {
        const controller = new AbortController();
        inFlight.current = controller;

        try {
          const body = new FormData();
          body.append("fileUri", source.uri);
          body.append("fileName", source.name);
          body.append("count", String(wanted));
          const done = [...(excludeFronts ?? []), ...cards.map((card) => card.front)];
          if (done.length > 0) {
            body.append("exclude", JSON.stringify(done));
          }

          const response = await fetch("/api/generate", {
            method: "POST",
            headers: { "x-gemini-key": apiKey },
            body,
            signal: controller.signal,
          });

          // The server already waited; a short second wait often still wins.
          if ((response.status === 429 || response.status === 503) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 2000 : 5000));
            if (cancelled.current) throw new DOMException("Stopped", "AbortError");
            continue;
          }
          return response;
        } finally {
          inFlight.current = null;
        }
      }
    }

    // Ask for the deck in slices; every slice is told what the deck already holds.
    while (cards.length < total && !cancelled.current) {
      const wanted = Math.min(BATCH, total - cards.length);

      try {
        const response = await askForCards(wanted);
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          problem = {
            message: data.error ?? "Something went wrong. Please try again.",
            keyProblem: response.status === 401 || response.status === 429,
          };
          break;
        }

        const fresh = ((data.cards ?? []) as Card[]).filter((card) => {
          const key = keyOf(card.front);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        cards.push(...fresh);
        setMade(cards.length);

        // Nothing new and nothing left to ask for: stop rather than loop.
        if (fresh.length === 0 || data.partial === true) break;
      } catch {
        // An aborted slice is the user stopping, not a failure.
        if (cancelled.current) break;
        problem = { message: "Could not reach the server. Check your connection and try again.", keyProblem: false };
        break;
      } finally {
        inFlight.current = null;
      }
    }

    // The deck is made, stopped or failed: the uploaded copy can go.
    releasePdf(source.name);
    setBusy(false);

    if (cards.length === 0) {
      // Cancelling before a single card is no error, just an empty run.
      if (cancelled.current) return;
      setKeyProblem(problem?.keyProblem ?? false);
      setError(problem?.message ?? "Gemini could not make flashcards from that PDF. Please try again.");
      return;
    }

    // A stopped, failed or short run still keeps every card made so far.
    onGenerated(cards, pdf.name, cancelled.current || problem !== null || cards.length < total);
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight break-words sm:text-4xl">{title}</h1>
        <p className="text-base text-muted">{description}</p>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files?.[0] ?? null);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition sm:p-8 ${
          dragging ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center gap-3 rounded-xl py-8"
        >
          <span className="text-4xl" aria-hidden>
            📄
          </span>
          <span className="text-lg font-medium">
            {file ? "Choose a different PDF" : "Tap to choose a PDF"}
          </span>
          <span className="text-base text-muted">or drag and drop it here · max 4 MB</span>
        </button>
        {file ? (
          <p className="mt-3 truncate rounded-lg bg-accent-soft px-3 py-2 text-sm font-medium break-all">
            {file.name}
          </p>
        ) : null}
      </div>

      <label className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
        <span className="text-base font-medium">Number of cards</span>
        <input
          type="number"
          min={5}
          step={1}
          value={count}
          onChange={(event) => setCount(Number(event.target.value))}
          onBlur={() => setCount((value) => Math.max(5, Math.round(value) || 20))}
          className="h-12 w-20 rounded-lg border border-line bg-canvas px-3 text-center text-base text-ink outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15"
        />
      </label>

      {error ? (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          <p>{error}</p>
          {keyProblem ? (
            <button type="button" onClick={onEditKey} className="self-start underline underline-offset-4">
              Change API key
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        onClick={generate}
        disabled={!file || busy}
        className="flex min-h-16 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-lg font-semibold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50 disabled:hover:brightness-100"
      >
        {busy ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
            Making flashcards…
          </>
        ) : (
          "Generate"
        )}
      </button>

      {busy ? (
        <div ref={progressRef} className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={count}
            aria-valuenow={made}
            className="h-1.5 w-full overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-500"
              style={{ width: `${Math.min(100, (made / count) * 100)}%` }}
            />
          </div>
          <p className="text-center text-sm text-muted">
            {uploading
              ? "Sending the PDF to Gemini…"
              : made > 0
                ? `${made} of ${count} cards made…`
                : "Gemini is reading your PDF. This usually takes under a minute."}
          </p>
          <button
            type="button"
            onClick={cancel}
            className="mx-auto min-h-11 rounded-xl border border-line bg-surface px-5 text-sm font-medium transition hover:border-accent/40"
          >
            {made > 0 ? `Stop and keep ${made} card${made === 1 ? "" : "s"}` : "Cancel"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
