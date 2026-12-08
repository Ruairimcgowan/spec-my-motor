/**
 * Turning a dealer's stock feed (CSV, XML or JSON) into a flat list of records
 * (`Record<string, string>`), one per car. Field mapping happens afterwards in mapping.ts.
 */
import { XMLParser } from "fast-xml-parser";

export type FeedType = "csv" | "xml" | "json";
export type RawRecord = Record<string, string>;

/** A small RFC 4180 CSV parser: quoted fields, escaped quotes ("") and newlines inside quotes. */
export function parseCsv(text: string): RawRecord[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, ""); // strip a byte-order mark
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => r.some((f) => f.trim() !== ""));
  if (nonEmpty.length === 0) return [];
  const header = nonEmpty[0].map((h) => h.trim());
  return nonEmpty.slice(1).map((r) => {
    const rec: RawRecord = {};
    header.forEach((h, i) => {
      if (h) rec[h] = (r[i] ?? "").trim();
    });
    return rec;
  });
}

/** Flatten nested objects into "a.b" keys; arrays of scalars become "|"-joined strings. */
function flatten(obj: unknown, prefix = "", out: RawRecord = {}): RawRecord {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    if (obj.every((x) => x === null || typeof x !== "object")) {
      out[prefix] = obj.map(String).join("|");
    } else {
      // Arrays of objects (e.g. <option><code>..</code></option>): collect each leaf as a list.
      const leaves: Record<string, string[]> = {};
      for (const item of obj)
        for (const [k, v] of Object.entries(flatten(item))) (leaves[k] ??= []).push(v);
      for (const [k, vs] of Object.entries(leaves))
        out[prefix ? `${prefix}.${k}` : k] = vs.join("|");
    }
    return out;
  }
  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>))
      flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  out[prefix] = String(obj).trim();
  return out;
}

function getPath(obj: unknown, path: string | undefined): unknown {
  if (!path) return obj;
  return path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], obj);
}

/** Find the list of cars: at `listPath` if given, otherwise the first array found. */
function findList(root: unknown, listPath?: string): unknown[] {
  const at = getPath(root, listPath);
  if (Array.isArray(at)) return at;
  if (listPath && at && typeof at === "object") return [at]; // a feed with a single car
  const queue: unknown[] = [root];
  while (queue.length) {
    const node = queue.shift();
    if (Array.isArray(node)) return node;
    if (node && typeof node === "object") queue.push(...Object.values(node));
  }
  return [];
}

export function parseJson(text: string, listPath?: string): RawRecord[] {
  return findList(JSON.parse(text), listPath).map((item) => flatten(item));
}

export function parseXml(text: string, listPath?: string): RawRecord[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    parseTagValue: false, // keep "0123" and "C4G" as strings
    trimValues: true,
  });
  return findList(parser.parse(text), listPath).map((item) => flatten(item));
}

export function parseFeed(type: FeedType, text: string, listPath?: string): RawRecord[] {
  if (type === "csv") return parseCsv(text);
  if (type === "xml") return parseXml(text, listPath);
  return parseJson(text, listPath);
}

/** Guess the feed type from a file name or the content itself. */
export function sniffFeedType(text: string, fileName?: string): FeedType {
  const ext = fileName?.toLowerCase().split(".").pop();
  if (ext === "csv" || ext === "xml" || ext === "json") return ext;
  const head = text.trimStart();
  if (head.startsWith("<")) return "xml";
  if (head.startsWith("{") || head.startsWith("[")) return "json";
  return "csv";
}
