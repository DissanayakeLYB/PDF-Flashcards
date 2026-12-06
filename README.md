# PDF Flashcards

Upload one PDF, get flashcards from Gemini, and study them on the same page.
Decks are saved in your browser's localStorage. One user only.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from the example and fill it in:

   ```bash
   cp .env.example .env.local
   ```

   - `GEMINI_API_KEY` — from [Google AI Studio](https://aistudio.google.com/apikey)
   - `GEMINI_MODEL` — optional, defaults to `gemini-3.8-flash`
   - `APP_PASSWORD` — the password you type on the first screen

3. Run the development server:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000. To test on your phone, open the LAN address
   printed by Next.js (e.g. `http://192.168.1.20:3000`).

Commands: `npm run dev`, `npm run build`, `npm run lint`.

## API

`POST /api/generate` takes multipart form data with `file` (PDF, max 4 MB) and
`count` (5–50, default 20) and returns `{ "cards": [{ "front", "back" }] }`.
