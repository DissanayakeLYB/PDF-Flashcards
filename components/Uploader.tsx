"use client";

import { useRef, useState } from "react";
import type { Card } from "@/lib/types";

const MAX_BYTES = 4 * 1024 * 1024;

type Props = {
  apiKey: string;
  onEditKey: () => void;
  onGenerated: (cards: Card[], fileName: string, partial: boolean) => void;
};

export default function Uploader({ apiKey, onEditKey, onGenerated }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyProblem, setKeyProblem] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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

  async function generate() {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    setKeyProblem(false);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("count", String(count));

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "x-gemini-key": apiKey },
        body,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setKeyProblem(response.status === 401 || response.status === 429);
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      // A partial reply still holds every card Gemini finished before it stopped.
      onGenerated(data.cards as Card[], file.name, data.partial === true);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">New deck</h1>
        <p className="text-base text-muted">One PDF in, a deck of flashcards out.</p>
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
        <p className="text-center text-sm text-muted">
          Gemini is reading your PDF. This usually takes under a minute.
        </p>
      ) : null}
    </div>
  );
}
