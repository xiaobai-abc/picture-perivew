import fsSync from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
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

/** 读 roots.json；文件不存在返回 null（尚未初始化），格式损坏直接抛错避免静默重置用户列表 */
async function readDirsFile(): Promise<string[] | null> {
  const { ROOTS_FILE } = await import("./config");
  let raw: string;
  try {
    raw = fsSync.readFileSync(ROOTS_FILE, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
  const parsed = JSON.parse(raw) as { dirs?: unknown };
  if (!Array.isArray(parsed.dirs)) throw new HttpError(500, "roots.json 内容损坏，请检查 .data/roots.json");
  return parsed.dirs.filter((s): s is string => typeof s === "string");
}

async function writeDirsFile(dirs: string[]): Promise<void> {
  const { ROOTS_FILE } = await import("./config");
  fsSync.mkdirSync(path.dirname(ROOTS_FILE), { recursive: true });
  fsSync.writeFileSync(ROOTS_FILE, JSON.stringify({ dirs }, null, 2));
}

let cached: Root[] | null = null;

/** 增删根后必须调用，否则模块级缓存会一直端出旧列表 */
function invalidate() {
  cached = null;
}

/** 根目录注册表：roots.json 里的目录一个只读根，UPLOAD_DIR 一个可写根（同路径时合并为可写） */
export async function getRoots(): Promise<Root[]> {
  if (cached) return cached;
  const { GALLERY_DIRS, UPLOAD_DIR, ADMIN_PASSWORD } = await import("./config");
  fsSync.mkdirSync(UPLOAD_DIR, { recursive: true });
  const uploadReal = fsSync.realpathSync(UPLOAD_DIR);
  let dirs = await readDirsFile();
  if (dirs === null) {
    dirs = GALLERY_DIRS; // 首次运行把 env 配置落盘为种子，此后以文件和界面为准
    await writeDirsFile(dirs);
  }
  const roots: Root[] = [];
  const usedIds = new Set<string>();
  dirs.forEach((dir, i) => {
    let real = dir;
    try {
      real = fsSync.realpathSync(dir);
    } catch { /* 目录尚未创建时按字面路径处理 */ }
    if (real === uploadReal) return; // 与上传目录同一路径，由可写根代表
    let id = `g-${slug(path.basename(dir)) || i}`;
    // 中文名 slug 后同为 "dir"，撞车时用路径哈希派生，避免随列表增删漂移
    if (usedIds.has(id)) id = `g-${createHash("sha1").update(dir).digest("hex").slice(0, 8)}`;
    usedIds.add(id);
    roots.push({
      id,
      label: path.basename(dir) || dir,
      base: dir,
      writable: false,
    });
  });
  // 上传根固定用短标签：目录 basename 可能很长（如 Pictures-preview-uploads），会撑爆选择器；完整路径在管理页根目录列表可见
  roots.push({ id: "up", label: "上传", base: UPLOAD_DIR, writable: true });
  if (!ADMIN_PASSWORD) {
    for (const r of roots) if (r.writable) r.writable = false;
  }
  cached = roots;
  return roots;
}

/** 用户在管理页输入的路径 → 绝对路径：支持 ~ 展开；添加与校验共用同一套语义 */
export function expandUserPath(input: string): string {
  const t = input.trim();
  const expanded = t === "~" || t.startsWith("~/") ? path.join(os.homedir(), t.slice(1)) : t;
  return path.resolve(/* turbopackIgnore: true */ expanded);
}

/** 管理页添加只读显示根：支持绝对路径或 ~ 开头，校验为已存在目录后写入 roots.json 立即生效 */
export async function addRootDir(input: string): Promise<Root> {
  const { UPLOAD_DIR } = await import("./config");
  const p = input.trim();
  if (!p) throw new HttpError(400, "路径不能为空");
  const abs = expandUserPath(p);
  let real: string;
  try {
    real = fsSync.realpathSync(abs);
  } catch {
    throw new HttpError(400, `目录不存在：${abs}`);
  }
  if (!fsSync.statSync(real).isDirectory()) throw new HttpError(400, `不是目录：${abs}`);
  const samePath = (d: string) => {
    try {
      return fsSync.realpathSync(d) === real;
    } catch {
      return false;
    }
  };
  const roots = await getRoots(); // 顺带完成首次落盘播种
  if (samePath(UPLOAD_DIR) || roots.some((r) => samePath(r.base))) throw new HttpError(400, "该目录已在根列表中");
  const dirs = (await readDirsFile()) ?? [];
  dirs.push(abs);
  await writeDirsFile(dirs);
  invalidate();
  const added = (await getRoots()).find((r) => samePath(r.base));
  if (!added) throw new HttpError(500, "添加后未在根列表找到，请检查路径");
  return added;
}

/** 按 id 移除显示根：只解除关联并写回文件，不碰磁盘上的图片 */
export async function removeRootDir(id: string): Promise<void> {
  const roots = await getRoots();
  const target = roots.find((r) => r.id === id && !r.writable);
  if (!target) throw new HttpError(404, `未知目录: ${id}`);
  const dirs = await readDirsFile();
  if (!dirs) return;
  const next = dirs.filter((d) => d !== target.base);
  if (next.length === dirs.length) throw new HttpError(404, `roots.json 中未找到: ${id}`);
  await writeDirsFile(next);
  invalidate();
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
