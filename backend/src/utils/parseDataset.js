import { parse } from "csv-parse/sync";

const pick = (row, keys) => {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
};

export const MIN_ROWS = 5;
export const MAX_ROWS = 20000;

/** Accepts .jsonl / .json / .csv and returns normalized {instruction, input, output} rows. */
export function parseDataset(buffer, filename) {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const ext = filename.toLowerCase().split(".").pop();
  let rows;

  if (ext === "csv") {
    rows = parse(text, { columns: true, skip_empty_lines: true, trim: true, relax_column_count: true });
  } else if (ext === "json") {
    const data = JSON.parse(text);
    rows = Array.isArray(data) ? data : data.data;
  } else if (ext === "jsonl") {
    rows = text
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((line, i) => {
        try {
          return JSON.parse(line);
        } catch {
          throw new Error(`Invalid JSON on line ${i + 1}`);
        }
      });
  } else {
    throw new Error("Unsupported file type. Upload .jsonl, .json or .csv");
  }

  if (!Array.isArray(rows)) throw new Error("Could not find an array of examples in the file");

  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    let instruction = pick(r, ["instruction", "prompt", "question"]);
    let input = pick(r, ["input", "context"]);
    if (!instruction) {
      instruction = input;
      input = "";
    }
    const output = pick(r, ["output", "response", "answer", "completion"]);
    if (instruction && output) out.push({ instruction, input, output });
  }

  if (out.length < MIN_ROWS) {
    throw new Error(
      `Found ${out.length} usable rows; need at least ${MIN_ROWS}. Rows need instruction/prompt/question and output/response/answer fields.`
    );
  }
  if (out.length > MAX_ROWS) throw new Error(`Too many rows (max ${MAX_ROWS})`);
  return out;
}
