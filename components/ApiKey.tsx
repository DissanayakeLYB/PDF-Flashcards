"use client";

import { useState } from "react";

type Props = {
  initial?: string;
  onSave: (key: string) => void;
  onCancel?: () => void;
};

export default function ApiKey({ initial = "", onSave, onCancel }: Props) {
  const [value, setValue] = useState(initial);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const key = value.trim();
    if (key.length < 20 || /\s/.test(key)) {
      setError("That does not look like a Gemini API key. Paste the whole key.");
      return;
    }
    onSave(key);
  }

  return (
    <div className="flex flex-1 flex-col justify-center gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Your Gemini API key</h1>
        <p className="text-sm text-muted">
          Saved only in this browser&apos;s localStorage and sent with each request to make
          flashcards. It is never written to a database or the repository.
        </p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">API key</span>
          <input
            autoFocus
            type={show ? "text" : "password"}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            placeholder="Paste your key"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="min-h-12 w-full rounded-xl border border-line bg-surface px-4 font-mono text-sm outline-none focus:border-accent"
          />
        </label>

        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={show}
            onChange={(event) => setShow(event.target.checked)}
            className="size-4 accent-current"
          />
          Show key
        </label>

        {error ? (
          <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={!value.trim()}
          className="flex min-h-14 items-center justify-center rounded-xl bg-accent px-4 text-base font-semibold text-accent-ink transition active:scale-[0.99] disabled:opacity-50"
        >
          Save key
        </button>

        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 text-sm text-muted underline-offset-4 hover:underline"
          >
            Cancel
          </button>
        ) : null}
      </form>

      <a
        href="https://aistudio.google.com/apikey"
        target="_blank"
        rel="noreferrer"
        className="text-sm text-muted underline underline-offset-4"
      >
        Get a key from Google AI Studio
      </a>
    </div>
  );
}
