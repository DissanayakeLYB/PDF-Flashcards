import { downloadBlob, safeName } from "./decks";
import type { Deck } from "./types";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM = MARGIN + 16;

/* Rough Helvetica advance widths (in em) so text wraps without embedding a font. */
function charWidth(char: string): number {
  if (char === " ") return 0.28;
  if ("iljI.,:;'!|()[]".includes(char)) return 0.29;
  if ("ftr-/*\"\\".includes(char)) return 0.34;
  if ("mwMW@".includes(char)) return 0.86;
  if (char >= "A" && char <= "Z") return 0.68;
  if (char >= "0" && char <= "9") return 0.556;
  return 0.55;
}

function textWidth(text: string, size: number, bold: boolean): number {
  let em = 0;
  for (const char of text) em += charWidth(char) * (bold ? 1.06 : 1);
  return em * size;
}

function wrap(text: string, size: number, bold: boolean, width: number): string[] {
  const lines: string[] = [];
  let line = "";

  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line && textWidth(word, size, bold) > width) {
      let chunk = "";
      for (const char of word) {
        if (chunk && textWidth(chunk + char, size, bold) > width) {
          lines.push(chunk);
          chunk = char;
        } else {
          chunk += char;
        }
      }
      line = chunk;
      continue;
    }

    const candidate = line ? `${line} ${word}` : word;
    if (textWidth(candidate, size, bold) <= width) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }

  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

const REPLACEMENTS: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2212": "-",
  "\u2026": "...",
  "\u2022": "-",
  "\u00b7": "-",
  "\u2192": "->",
  "\u00a0": " ",
};

/** PDF strings are Latin-1; fold the text to printable ASCII. */
function toAscii(text: string): string {
  let out = "";
  for (const char of text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")) {
    if (char >= " " && char <= "~") out += char;
    else out += REPLACEMENTS[char] ?? "?";
  }
  return out;
}

function escapeText(text: string): string {
  return toAscii(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function textLine(x: number, y: number, size: number, bold: boolean, text: string): string {
  const font = bold ? "F2" : "F1";
  return `BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapeText(text)}) Tj ET\n`;
}

export function buildDeckPdf(deck: Deck): Uint8Array<ArrayBuffer> {
  const pages: string[][] = [[]];
  let y = PAGE_HEIGHT - MARGIN;

  const page = () => pages[pages.length - 1];

  function newPage() {
    pages.push([]);
    y = PAGE_HEIGHT - MARGIN;
  }

  function drawLines(lines: string[], size: number, bold: boolean, leading: number) {
    for (const line of lines) {
      if (y - leading < BOTTOM) newPage();
      page().push(textLine(MARGIN, y, size, bold, line));
      y -= leading;
    }
  }

  drawLines(wrap(deck.name, 20, true, CONTENT_WIDTH), 20, true, 26);
  drawLines(
    wrap(
      `${deck.cards.length} card${deck.cards.length === 1 ? "" : "s"} · ${new Date(
        deck.createdAt,
      ).toLocaleDateString()}`,
      10,
      false,
      CONTENT_WIDTH,
    ),
    10,
    false,
    14,
  );
  y -= 18;

  deck.cards.forEach((card, index) => {
    const front = wrap(`${index + 1}. ${card.front}`, 12, true, CONTENT_WIDTH);
    const back = wrap(
      card.page ? `${card.back} (page ${card.page})` : card.back,
      11,
      false,
      CONTENT_WIDTH,
    );
    const needed = front.length * 16 + back.length * 15;

    if (needed < PAGE_HEIGHT - 2 * MARGIN - 40 && y - needed < BOTTOM) newPage();

    drawLines(front, 12, true, 16);
    y -= 3;
    drawLines(back, 11, false, 15);
    y -= 16;
  });

  const total = pages.length;
  pages.forEach((ops, index) => {
    ops.push(textLine(MARGIN, 30, 8, false, `${deck.name} · page ${index + 1} of ${total}`));
  });

  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 5 + index * 2);

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  pages.forEach((ops, index) => {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    const stream = ops.join("");

    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}endstream`;
  });

  const parts: string[] = ["%PDF-1.4\n"];
  const offsets: number[] = [];
  let offset = parts[0].length;

  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = offset;
    const chunk = `${id} 0 obj\n${objects[id]}\nendobj\n`;
    parts.push(chunk);
    offset += chunk.length;
  }

  const xrefStart = offset;
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }

  parts.push(xref);
  parts.push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return new TextEncoder().encode(parts.join(""));
}

export function exportPdf(deck: Deck): void {
  downloadBlob(
    `${safeName(deck.name)}.pdf`,
    new Blob([buildDeckPdf(deck)], { type: "application/pdf" }),
  );
}
