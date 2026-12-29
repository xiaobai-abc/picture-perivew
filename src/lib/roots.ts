import fsSync from "node:fs";
import path from "node:path";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Root {
  id: string;
  label: string;
  /** 绝对路径 */
  base: string;
  writable: boolean;
}

function slug(s: string): string {
  return s.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "dir";
}

let cached: Root[] | null = null;

/** 根目录注册表：每个 GALLERY_DIR 一个只读根，UPLOAD_DIR 一个可写根（同路径时合并为可写） */
export async function getRoots(): Promise<Root[]> {
  if (cached) return cached;
  const { GALLERY_DIRS, UPLOAD_DIR, ADMIN_PASSWORD } = await import("./config");
  fsSync.mkdirSync(UPLOAD_DIR, { recursive: true });
  const uploadReal = fsSync.realpathSync(UPLOAD_DIR);
  const roots: Root[] = [];
  GALLERY_DIRS.forEach((dir, i) => {
    let real = dir;
    try {
      real = fsSync.realpathSync(dir);
    } catch { /* 目录尚未创建时按字面路径处理 */ }
    if (real === uploadReal) return; // 与上传目录同一路径，由可写根代表
    roots.push({
      id: `g-${slug(path.basename(dir)) || i}`,
      label: path.basename(dir) || dir,
      base: dir,
      writable: false,
    });
  });
  roots.push({ id: "up", label: path.basename(UPLOAD_DIR) || "uploads", base: UPLOAD_DIR, writable: true });
  if (!ADMIN_PASSWORD) {
    for (const r of roots) if (r.writable) r.writable = false;
  }
  cached = roots;
  return roots;
}

export async function getRoot(id: string): Promise<Root> {
  const roots = await getRoots();
  const r = roots.find((x) => x.id === id);
  if (!r) throw new HttpError(404, `未知目录: ${id}`);
  return r;
}

/**
 * 把 URL 里的相对路径安全解析到根目录内。
 * 拒绝：绝对路径、.. 段、以 . 开头的段（屏蔽 .trash 等）、符号链接逃逸。
 * 返回 null 表示越界；文件不存在时仍返回拼接路径由调用方 stat。
 */
export function safeResolveAbs(root: Root, rel: string): string | null {
  if (!rel) return root.base;
  const norm = rel.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const segs = norm.split("/");
  if (segs.some((s) => !s || s === ".." || s === "." || s.startsWith("."))) return null;
  if (path.isAbsolute(norm)) return null;
  return path.resolve(root.base, ...segs);
}

/** 校验已存在的文件确实位于根目录（realpath 级）内 */
export async function ensureInside(root: Root, abs: string): Promise<boolean> {
  const [baseReal, real] = await Promise.all([
    fsSync.promises.realpath(root.base).catch(() => null),
    fsSync.promises.realpath(abs).catch(() => null),
  ]);
  if (!baseReal || !real) return false;
  return real === baseReal || real.startsWith(baseReal + path.sep);
}
