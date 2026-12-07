# PDF Flashcards

Upload one PDF, get flashcards from Gemini, and study them on the same page.
Decks are saved in your browser's localStorage and can be exported as CSV, JSON
or a printable PDF. Built for one user, works on a phone, no sign-in.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example env file and fill it in:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | yes | Create one in [Google AI Studio](https://aistudio.google.com/apikey). Server only, never sent to the browser. |
   | `GEMINI_API_KEY_2` | no | Backup key, tried automatically when the first is rejected or rate limited. |
   | `GEMINI_MODEL` | no | Defaults to `gemini-3.6-flash`. |

3. Start the app:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000.

## Using it on your phone

Run `npm run dev` and open the LAN address Next.js prints (for example
`http://192.168.1.20:3000`). Both devices must be on the same Wi-Fi network.

## Commands

```bash
npm run dev     # development server
npm run build   # production build
npm start       # serve the production build
npm run lint    # eslint
```

## Deploy to Vercel

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com/new), import the repository. The defaults are fine
   (framework: Next.js). `vercel.json` pins the framework to Next.js, so a project
   imported with the "Other" preset still builds correctly. If a deployment fails
   with `STATIC_BUILD_NO_OUT_DIR`, set **Settings → Framework Preset** to Next.js
   and clear the Output Directory override.
3. Before the first deploy, or right after it, open **Settings → Environment
   Variables** and add `GEMINI_API_KEY`, and optionally `GEMINI_API_KEY_2`
   (fallback key) and `GEMINI_MODEL` for the Production (and Preview)
   environments.
4. Redeploy so the variables are picked up, then open the deployment URL on your
   phone.

Notes for deployment: uploads are limited to 4 MB and generation is capped at 60
seconds per request (Vercel's Hobby limit). Decks live in the browser, so they do
not sync between devices. There is no password: anyone who finds the URL can
generate cards on your Gemini key, so keep the URL to yourself or enable Vercel
Deployment Protection in the project settings.

## API

`POST /api/generate` accepts multipart form data with `file` (PDF, max 4 MB) and
`count` (5–50, default 20) and returns `{ "cards": [{ "front", "back" }] }`. It
uses `GEMINI_API_KEY`, falling back to `GEMINI_API_KEY_2`.
