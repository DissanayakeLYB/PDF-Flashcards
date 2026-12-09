# PDF Flashcards

Upload one PDF, get flashcards from Gemini, and study them on the same page.
On first launch the app asks for your own Gemini API key and keeps it in
localStorage, so it stays on the device you enter it on. Decks are saved in
localStorage too and can be exported as CSV, JSON, a printable PDF or a
tab-separated **Anki** file that Anki's text import reads without column
mapping; a JSON export can be imported again with **Import deck**, which is how
a deck moves to a new browser or phone. When Gemini can tell, each card also
keeps the PDF page its fact came from, shown under the answer. **Back up all** writes every deck, with its review
dates, into one file, and **Restore backup** reads that file back; a deck that
is already in the browser is left alone, so a restore never overwrites your
current copy. **Delete** can be undone from the bar that appears for ten
seconds. The deck count line shows how much of the browser's storage the decks
take, and a search box appears once there are four decks. **Cards** on a deck opens the card list, where a card
can be edited or deleted, a card can be typed in by hand, and **Add more from
the PDF** makes extra cards from the same PDF while skipping the cards the deck
already has. Built for one user, works on a phone, no sign-in.

Studying is spaced, with three grades. **Know it** schedules a card 3, then 7,
then 21, then 60 days out. **Hard** keeps the card on the step it is on, so a
card you barely knew does not move further away. **Again** starts over at one
day. On a keyboard, 1, 2 and 3 give the three grades. Each deck shows how many
cards are due today, and Study opens with those; the summary offers the rest of
the deck when there are more cards waiting. **Study N cards due today**
at the top of the decks screen puts the due cards of every deck into one round,
so you do not have to open each deck in turn. The schedule follows each
card's own ID, so editing or deleting one card leaves the dates of the other
cards alone; the dates also travel with an exported deck and come back on
import.

A round is saved as you go. Close the tab in the middle of a deck and the same
card comes back, with the cards you already marked and the card's flipped side.
**Close** ends the round, so the next visit starts at the first card again.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Optionally copy the example env file:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | no | Only a server fallback. The app asks for your key on first launch and keeps it in localStorage; create one in [Google AI Studio](https://aistudio.google.com/apikey). |
   | `GEMINI_API_KEY_2` | no | Backup server key, tried when the first is rejected or rate limited. |
   | `GEMINI_MODEL` | no | Defaults to `gemini-3.6-flash`. |

   You do not need any env variable to use the app: paste your key into the
   first screen. It is stored only in that browser and sent with each generate
   request. Use the **Gemini API key** button on the decks screen to replace it.

3. Start the app:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000.

## Using it on your phone

Run `npm run dev` and open the LAN address Next.js prints (for example
`http://192.168.1.20:3000`). Both devices must be on the same Wi-Fi network.

## Install it and study offline

On a phone, open the site and choose **Add to Home screen** (Safari) or
**Install app** (Chrome). It then opens without the browser bars and keeps its
own icon.

After the first visit the app saves its own pages and scripts, so the decks,
the review dates and studying all keep working with no network. Only making a
new deck needs Gemini, which needs a connection. The offline cache is on for a
production build (`npm run build` then `npm start`) and off in `npm run dev`,
so development always shows the newest code.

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
3. You do not have to set any environment variables: the app asks each visitor
   for their own key and keeps it in their browser. If you add
   `GEMINI_API_KEY` on Vercel, requests without a browser key fall back to it
   (handy for your own use, risky on a public URL). `GEMINI_MODEL` and
   `GEMINI_API_KEY_2` are optional too.
4. Redeploy, then open the deployment URL on your phone and paste your key once.
   It is remembered there on later visits.

Notes for deployment: uploads are limited to 4 MB and each generation call is
capped at 120 seconds. A deck is built in slices of 25 cards, one request each,
so a long deck is many short calls instead of one call that times out; the
progress bar counts the cards that have landed, and **Stop and keep N cards**
ends the run early with the cards made so far saved as the deck. The PDF goes to
Gemini once per run and is deleted when the run ends, so a 100-card deck does
not upload the file four times. If Gemini is
busy or rate limited, the server waits 2 seconds and then 6 seconds and asks
again, and the browser retries a busy slice twice more before it shows an error,
so a long deck usually finishes without you touching it. Decks and the key live in the
browser, so they do not sync between devices: enter the key once per device or
browser. There is no password, but without a server key any visitor must supply
their own, so strangers cannot spend yours unless you set `GEMINI_API_KEY`.

## API

`POST /api/pdf` takes the same `file` (PDF, max 4 MB) and sends it to Gemini's
file store once. It returns `{ "name", "uri", "mimeType", "expiresAt" }`. The
app then sends `fileUri` and `fileName` to `/api/generate` instead of the PDF
bytes, so a long deck uploads the PDF once, not once per batch. When the deck is
finished or stopped, the app calls `DELETE /api/pdf?name=files/...` to remove
the upload; Gemini also drops it after 48 hours.

`POST /api/generate` accepts multipart form data with either `file` (PDF, max
4 MB) or `fileUri` (a PDF already uploaded with `/api/pdf`), plus `count` (1–40
cards for this call, default 20). It returns
`{ "cards": [{ "id", "front", "back", "page" }], "partial": false }`, where
`page` is the PDF page the fact came from, or an empty string. `partial` is `true` when
Gemini stopped early, in which case the cards it did finish are still returned.
Pass `exclude` as a JSON array of card fronts the deck already holds — they are
listed in the prompt so the new slice does not repeat them. That is how the app
builds a deck of any size: repeated calls of up to 40 cards each.
Send the user's key in the `x-gemini-key` header. Without that header it uses the
server's `GEMINI_API_KEY`, falling back to `GEMINI_API_KEY_2`.
