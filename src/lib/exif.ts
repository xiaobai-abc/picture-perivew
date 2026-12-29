import fs from "node:fs/promises";
import exifr from "exifr";
import { HttpError, getRoot, safeResolveAbs } from "./roots";
import { extOf } from "./config";

/** 读取拍摄时间（EXIF 优先，回退文件 mtime），epoch ms */
export async function shotTimeMs(abs: string, fallbackMtimeMs: number): Promise<number> {
  const t = await exifShotTime(abs);
  return t ?? fallbackMtimeMs;
}

async function exifShotTime(abs: string): Promise<number | null> {
  try {
    const meta = await exifr.parse(abs, { pick: ["DateTimeOriginal", "CreateDate", "ModifyDate"] });
    const d: Date | undefined = meta?.DateTimeOriginal ?? meta?.CreateDate ?? meta?.ModifyDate;
    return d && !Number.isNaN(d.getTime()) ? d.getTime() : null;
  } catch {
    return null;
  }
}

export async function readExif(rootId: string, rel: string) {
  const r = await getRoot(rootId);
  const abs = safeResolveAbs(r, rel);
  if (!abs) throw new HttpError(400, "非法路径");
  let meta: Record<string, unknown> | null = null;
  try {
    meta = await exifr.parse(abs, {
      pick: [
        "DateTimeOriginal", "CreateDate", "Make", "Model", "LensModel",
        "FNumber", "ExposureTime", "ISO", "FocalLength",
        "Orientation", "PixelWidth", "PixelHeight", "GPSLatitude", "GPSLongitude",
      ],
    });
  } catch { /* 无 EXIF 或非标准格式 */ }
  const st = await fs.stat(abs).catch(() => null);
  return {
    takenAt: meta?.DateTimeOriginal ?? meta?.CreateDate ?? null,
    camera: meta ? [meta.Make, meta.Model].filter(Boolean).join(" ") || null : null,
    lens: (meta?.LensModel as string) ?? null,
    exposure: meta
      ? {
          fNumber: meta.FNumber, shutter: meta.ExposureTime, iso: meta.ISO, focal: meta.FocalLength,
        }
      : null,
    width: (meta?.PixelWidth as number) ?? null,
    height: (meta?.PixelHeight as number) ?? null,
    gps: meta?.GPSLatitude != null && meta?.GPSLongitude != null
      ? { lat: meta.GPSLatitude as number, lng: meta.GPSLongitude as number }
      : null,
    size: st?.size ?? null,
    mtime: st?.mtimeMs ?? null,
    ext: extOf(rel),
  };
}
