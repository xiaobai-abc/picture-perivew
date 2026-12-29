import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { CACHE_DIR, THUMB_CACHE_MAX_BYTES, THUMB_MAX_EDGE, MIME, extOf } from "./config";

interface GenResult {
  bytes: Uint8Array;
  mime: string;
  /** 原格式直通（解码失败或无需缩放） */
  passthrough: boolean;
}

function cacheKey(abs: string, edge: number): string {
  return createHash("sha256").update(`${abs}|${edge}`).digest("hex").slice(0, 32);
}

let genCount = 0;

/**
 * 生成/读取缩略图。源文件 mtime 晚于缓存则重生成。
 * 解码失败（如系统不认识的 heic）时回退原图字节，由浏览器自行处理。
 */
export async function getThumb(abs: string, mtimeMs: number, edge = THUMB_MAX_EDGE): Promise<GenResult> {
  const ext = extOf(abs);
  if (ext === "svg") {
    return { bytes: new Uint8Array(await fs.readFile(abs)), mime: "image/svg+xml", passthrough: true };
  }

  await fs.mkdir(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${cacheKey(abs, edge)}.webp`);
  try {
    const st = await fs.stat(cacheFile);
    if (st.mtimeMs >= mtimeMs) {
      return { bytes: new Uint8Array(await fs.readFile(cacheFile)), mime: "image/webp", passthrough: false };
    }
  } catch { /* 缓存未命中 */ }

  const src = await fs.readFile(abs);
  let bytes: Uint8Array;
  try {
    bytes = await resizeToWebp(src, edge);
  } catch {
    return { bytes: new Uint8Array(src), mime: MIME[ext] ?? "application/octet-stream", passthrough: true };
  }
  await fs.writeFile(cacheFile, bytes).catch(() => {});
  if (++genCount % 200 === 0) void sweepCache();
  return { bytes, mime: "image/webp", passthrough: false };
}

async function resizeToWebp(buf: Buffer, edge: number): Promise<Uint8Array> {
  const sharp = (await import("sharp")).default;
  const out = await sharp(buf, { failOn: "none" })
    .rotate() // 按 EXIF Orientation 摆正，画廊和灯箱显示一致
    .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  if (!out.byteLength) throw new Error("resize empty");
  return new Uint8Array(out);
}

/** LRU（按缓存文件 mtime）裁剪到容量上限，保住 15GB 小盘的余量 */
async function sweepCache() {
  try {
    const names = await fs.readdir(CACHE_DIR);
    const files = await Promise.all(
      names.map(async (n) => {
        const p = path.join(CACHE_DIR, n);
        const st = await fs.stat(p).catch(() => null);
        return st?.isFile() ? { p, size: st.size, at: st.atimeMs } : null;
      })
    );
    const list = files.filter(Boolean) as { p: string; size: number; at: number }[];
    let total = list.reduce((s, f) => s + f.size, 0);
    if (total <= THUMB_CACHE_MAX_BYTES) return;
    list.sort((a, b) => a.at - b.at);
    for (const f of list) {
      if (total <= THUMB_CACHE_MAX_BYTES * 0.9) break;
      await fs.rm(f.p, { force: true }).catch(() => {});
      total -= f.size;
    }
  } catch { /* 清理失败不影响请求 */ }
}
