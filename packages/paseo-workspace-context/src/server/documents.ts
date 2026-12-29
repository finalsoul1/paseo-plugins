import { open } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import type { Document } from "../shared";

const HEAD_BYTES = 8 * 1024;

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

export function documentTitle(path: string, head: string): string | null {
  if (/\.html?$/i.test(path)) {
    const title = head.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
    return title?.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity]).replace(/\s+/g, " ").trim() || null;
  }
  const body = head.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  return body.match(/^#\s+(.+)$/m)?.[1].trim() || null;
}

// 지운 파일은 null 이다.
async function readHead(path: string): Promise<string | null> {
  try {
    const file = await open(path, "r");
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
      return buffer.subarray(0, bytesRead).toString("utf8");
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}

export async function listDocuments(written: Map<string, number>, directory: string | null, limit: number): Promise<Document[]> {
  const latest = new Map<string, number>();
  for (const [raw, at] of written) {
    if (!directory && !isAbsolute(raw)) continue;
    const path = resolve(directory ?? "/", raw);
    latest.set(path, Math.max(latest.get(path) ?? 0, at));
  }
  const documents: Document[] = [];
  for (const [path, writtenAt] of [...latest].sort((a, b) => b[1] - a[1])) {
    if (documents.length >= limit) break;
    const head = await readHead(path);
    if (head === null) continue;
    const inside = directory ? relative(directory, path) : "..";
    documents.push({ path: inside.startsWith("..") ? path : inside, title: documentTitle(path, head), writtenAt });
  }
  return documents;
}
