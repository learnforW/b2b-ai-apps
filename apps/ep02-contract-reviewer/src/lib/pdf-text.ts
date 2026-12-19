import { inflateSync } from "node:zlib";

function decodePdfLiteralString(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === "n") {
        out += "\n";
        i++;
      } else if (next === "r") {
        out += "\r";
        i++;
      } else if (next === "t") {
        out += "\t";
        i++;
      } else if (next === "(" || next === ")" || next === "\\") {
        out += next;
        i++;
      } else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? "";
        if (oct) {
          out += String.fromCharCode(parseInt(oct, 8));
          i += oct.length;
        }
      } else {
        out += next;
        i++;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function extractTextFromPdfContent(content: string): string {
  const chunks: string[] = [];
  // Match text blocks BT ... ET
  const btRegex = /BT([\s\S]*?)ET/g;
  let btMatch: RegExpExecArray | null;

  while ((btMatch = btRegex.exec(content)) !== null) {
    const block = btMatch[1];
    // Extract literal strings inside (...) followed by Tj or inside [...] TJ
    let i = 0;
    while (i < block.length) {
      if (block[i] === "(") {
        let depth = 1;
        let j = i + 1;
        let literal = "";
        while (j < block.length && depth > 0) {
          if (block[j] === "\\" && j + 1 < block.length) {
            literal += block[j] + block[j + 1];
            j += 2;
            continue;
          }
          if (block[j] === "(") depth++;
          else if (block[j] === ")") depth--;
          if (depth > 0) literal += block[j];
          j++;
        }
        const decoded = decodePdfLiteralString(literal);
        if (decoded.trim().length > 0) {
          chunks.push(decoded);
        }
        i = j;
      } else {
        i++;
      }
    }
    chunks.push("\n");
  }

  return chunks.join(" ").replace(/[ \t]+/g, " ").replace(/\n\s*\n/g, "\n").trim();
}

/**
 * Lightweight zero-dependency PDF text extractor for server-side verbatim quote grounding.
 * Handles both uncompressed streams and FlateDecode streams cleanly on Vercel Node.js runtime.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  const latin1 = buffer.toString("latin1");
  const extractedParts: string[] = [];

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(latin1)) !== null) {
    const streamHeaderStart = Math.max(0, match.index - 220);
    const headerSnippet = latin1.slice(streamHeaderStart, match.index);
    const isFlate = /\/FlateDecode\b/.test(headerSnippet);

    const rawStreamData = match[1];
    let decodedContent = rawStreamData;

    if (isFlate) {
      try {
        const compressed = Buffer.from(rawStreamData, "latin1");
        decodedContent = inflateSync(compressed).toString("latin1");
      } catch {
        // Skip streams that cannot be inflated (e.g., images or encrypted objects)
        continue;
      }
    }

    if (decodedContent.includes("BT") && decodedContent.includes("ET")) {
      const text = extractTextFromPdfContent(decodedContent);
      if (text.length > 0) {
        extractedParts.push(text);
      }
    }
  }

  return extractedParts.join("\n").trim();
}
