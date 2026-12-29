import fs from "node:fs/promises";
import path from "node:path";
import { CACHE_DIR, TRASH_DIR, TRASH_MAX_AGE_MS, TRASH_MAX_BYTES, extOf, isIgnoredDir, isImageName } from "./config";
import { shotTimeMs } from "./exif";
import { HttpError, Root, getRoot, getRoots, safeResolveAbs } from "./roots";

const MANIFEST = "_manifest.json";

export interface TrashItem {
  id: string;
  name: string;
  /** 删除前的相对路径（用于还原） */
  orig: string;
  size: number;
  deletedAt: number;
}

interface Manifest {
  items: TrashItem[];
}

async function readManifest(): Promise<Manifest> {
  try {
    return JSON.parse(await fs.readFile(path.join(TRASH_DIR, MANIFEST), "utf8"));
  } catch {
    return { items: [] };
  }
}

async function writeManifest(m: Manifest) {
  await fs.mkdir(TRASH_DIR, { recursive: true });
  await fs.writeFile(path.join(TRASH_DIR, MANIFEST), JSON.stringify(m));
}

/** 确保操作目标是可写根，否则 403（保护只读的 Pictures） */
export async function writableRoot(rootId: string): Promise<Root> {
  const r = await getRoot(rootId);
  if (!r.writable) throw new HttpError(403, `目录 ${r.label} 为只读`);
  return r;
}

function resolveWritableAbs(root: Root, rel: string): string {
  const abs = safeResolveAbs(root, rel);
  if (!abs) throw new HttpError(400, "非法路径");
  return abs;
}

async function uniquePath(abs: string): Promise<string> {
  try {
    await fs.stat(abs);
  } catch {
    return abs;
  }
  const dir = path.dirname(abs);
  const ext = path.extname(abs);
  const stem = path.basename(abs, ext);
  for (let i = 1; ; i++) {
    const cand = path.join(dir, `${stem}-${i}${ext}`);
    try {
      await fs.stat(cand);
    } catch {
      return cand;
    }
  }
}

/** 落地上传文件：重名自动加序号 */
export async function saveUpload(rootId: string, relDir: string, name: string, data: Uint8Array): Promise<string> {
  const root = await writableRoot(rootId);
  if (!isImageName(name)) throw new HttpError(400, `不支持的文件类型: ${name}`);
  const abs = await uniquePath(path.join(resolveWritableAbs(root, relDir), path.basename(name)));
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, data);
  return path.relative(root.base, abs);
}

export async function renameItem(rootId: string, rel: string, newName: string): Promise<string> {
  const root = await writableRoot(rootId);
  if (!isImageName(newName)) throw new HttpError(400, "新名称不是图片文件或缺少扩展名");
  const abs = resolveWritableAbs(root, rel);
  const dest = await uniquePath(path.join(path.dirname(abs), path.basename(newName)));
  await fs.rename(abs, dest);
  return path.relative(root.base, dest);
}

/** 移动：destDir 为根内相对目录；返回新的 rel */
export async function moveItem(rootId: string, rel: string, destDir: string): Promise<string> {
  const root = await writableRoot(rootId);
  const abs = resolveWritableAbs(root, rel);
  const destAbs = await uniquePath(path.join(resolveWritableAbs(root, destDir), path.basename(rel)));
  await fs.mkdir(path.dirname(destAbs), { recursive: true });
  await fs.rename(abs, destAbs);
  return path.relative(root.base, destAbs);
}

/** 删除即移入 .trash 并登记清单；超配额时最旧的自动彻底清除 */
export async function toTrash(rootId: string, rel: string): Promise<TrashItem> {
  const root = await writableRoot(rootId);
  const abs = resolveWritableAbs(root, rel);
  const st = await fs.stat(abs);
  if (!st.isFile()) throw new HttpError(400, "不是文件");
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const stored = `${id}_${path.basename(rel)}`;
  await fs.mkdir(TRASH_DIR, { recursive: true });
  await fs.rename(abs, path.join(TRASH_DIR, stored));
  const item: TrashItem & { stored: string } = {
    id, name: path.basename(rel), orig: rel, size: st.size, deletedAt: Date.now(), stored,
  };
  const m = await readManifest();
  m.items.push(item);
  await writeManifest(m);
  await enforceTrashQuota();
  return item;
}

export async function listTrash(): Promise<TrashItem[]> {
  const m = await readManifest();
  return m.items.map(({ id, name, orig, size, deletedAt }) => ({ id, name, orig, size, deletedAt }));
}

export async function restoreTrash(id: string): Promise<string> {
  const m = await readManifest();
  const idx = m.items.findIndex((x) => x.id === id);
  if (idx < 0) throw new HttpError(404, "回收站条目不存在");
  const item = m.items[idx] as TrashItem & { stored?: string };
  const root = await writableRoot("up");
  const dest = await uniquePath(path.join(root.base, item.orig));
  const src = path.join(TRASH_DIR, item.stored ?? `${id}_${path.basename(item.name)}`);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.rename(src, dest);
  m.items.splice(idx, 1);
  await writeManifest(m);
  return path.relative(root.base, dest);
}

export async function purgeTrash(ids: string[]) {
  const m = await readManifest();
  const keep: Manifest["items"] = [];
  for (const item of m.items) {
    if (ids.includes(item.id)) {
      const it = item as TrashItem & { stored?: string };
      await fs.rm(path.join(TRASH_DIR, it.stored ?? `${item.id}_${path.basename(item.name)}`), { force: true }).catch(() => {});
    } else {
      keep.push(item);
    }
  }
  m.items = keep;
  await writeManifest(m);
}

export async function emptyTrash() {
  const m = await readManifest();
  for (const item of m.items) {
    const it = item as TrashItem & { stored?: string };
    await fs.rm(path.join(TRASH_DIR, it.stored ?? `${item.id}_${path.basename(item.name)}`), { force: true }).catch(() => {});
  }
  await writeManifest({ items: [] });
}

/** 回收站超 1GB 或条目超 7 天 → 按删除时间从旧到新彻底清理 */
async function enforceTrashQuota() {
  const m = await readManifest();
  const now = Date.now();
  const doomed: string[] = [];
  let total = m.items.reduce((s, x) => s + x.size, 0);
  for (const item of [...m.items].sort((a, b) => a.deletedAt - b.deletedAt)) {
    if (now - item.deletedAt > TRASH_MAX_AGE_MS || total > TRASH_MAX_BYTES) {
      doomed.push(item.id);
      total -= item.size;
    }
  }
  if (doomed.length) await purgeTrash(doomed);
}

export interface OrganizePlanItem {
  from: string;
  to: string;
  dateSource: "exif" | "mtime";
}

/** 按拍摄时间归档到 YYYY/MM；dryRun 只出预览清单 */
export async function planOrganize(rootId: string, rels: string[], dryRun: boolean): Promise<OrganizePlanItem[]> {
  const root = dryRun ? await getRoot(rootId) : await writableRoot(rootId);
  const plans: OrganizePlanItem[] = [];
  for (const rel of rels) {
    const abs = resolveWritableAbs(root, rel);
    const st = await fs.stat(abs);
    const t = await shotTimeMs(abs, st.mtimeMs);
    const exifT = await exifPresent(abs);
    const d = new Date(t);
    const dir = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    plans.push({ from: rel, to: `${dir}/${path.basename(rel)}`, dateSource: exifT ? "exif" : "mtime" });
  }
  if (dryRun) return plans;
  const results: OrganizePlanItem[] = [];
  for (const p of plans) {
    const abs = resolveWritableAbs(root, p.from);
    const destAbs = await uniquePath(path.join(root.base, p.to));
    await fs.mkdir(path.dirname(destAbs), { recursive: true });
    await fs.rename(abs, destAbs);
    results.push({ ...p, to: path.relative(root.base, destAbs) });
  }
  return results;
}

async function exifPresent(abs: string): Promise<boolean> {
  const ext = extOf(abs);
  if (ext === "png" || ext === "svg" || ext === "webp" || ext === "gif" || ext === "bmp") return false;
  const { default: exifr } = await import("exifr");
  try {
    const meta = await exifr.parse(abs, { pick: ["DateTimeOriginal", "CreateDate"] });
    return Boolean(meta?.DateTimeOriginal ?? meta?.CreateDate);
  } catch {
    return false;
  }
}

/** 同尺寸分组后做全文 sha256，避免小盘机器上的无谓读取 */
export async function findDuplicates(): Promise<{ size: number; files: { rootId: string; rel: string }[] }[]> {
  const roots = await getRoots();
  const bySize = new Map<number, { rootId: string; rel: string; abs: string }[]>();
  const collect = async (root: Root, dir: string, prefix: string) => {
    let ents;
    try {
      ents = await fs.readdir(path.join(root.base, dir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (isIgnoredDir(e.name)) continue;
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      const abs = path.join(root.base, rel);
      if (e.isDirectory()) {
        await collect(root, rel, rel);
      } else if (e.isFile() && isImageName(e.name)) {
        const st = await fs.stat(abs).catch(() => null);
        if (!st) continue;
        const arr = bySize.get(st.size);
        if (arr) arr.push({ rootId: root.id, rel, abs });
        else bySize.set(st.size, [{ rootId: root.id, rel, abs }]);
      }
    }
  };
  await Promise.all(roots.map((r) => collect(r, "", "")));

  const groups: { size: number; files: { rootId: string; rel: string }[] }[] = [];
  const sizeGroups = [...bySize.entries()].filter(([, v]) => v.length > 1);
  const hashes = new Map<string, { rootId: string; rel: string }[]>();
  for (const [size, files] of sizeGroups) {
    for (const f of files) {
      const h = await sha256File(f.abs);
      if (!h) continue;
      const key = `${size}|${h}`;
      const arr = hashes.get(key);
      if (arr) arr.push({ rootId: f.rootId, rel: f.rel });
      else hashes.set(key, [{ rootId: f.rootId, rel: f.rel }]);
    }
  }
  for (const [key, files] of hashes) {
    if (files.length > 1) groups.push({ size: Number(key.split("|")[0]), files });
  }
  return groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1));
}

/** 流式哈希，避免大图整读进内存 */
async function sha256File(abs: string): Promise<string | null> {
  const { createHash } = await import("node:crypto");
  const { createReadStream } = await import("node:fs");
  return new Promise((resolve) => {
    const h = createHash("sha256");
    const s = createReadStream(abs);
    s.on("data", (c) => h.update(c));
    s.on("end", () => resolve(h.digest("hex")));
    s.on("error", () => resolve(null));
  });
}

export async function dirTree(rootId: string): Promise<string[]> {
  const root = await getRoot(rootId);
  const out: string[] = [];
  const walk = async (rel: string) => {
    const abs = safeResolveAbs(root, rel) ?? root.base;
    let ents;
    try {
      ents = await fs.readdir(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (!e.isDirectory() || isIgnoredDir(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      out.push(r);
      await walk(r);
    }
  };
  await walk("");
  return out.sort();
}

export async function adminStats() {
  const roots = await getRoots();
  const perRoot = await Promise.all(
    roots.map(async (r) => {
      let count = 0;
      let bytes = 0;
      const walk = async (dir: string) => {
        let ents;
        try {
          ents = await fs.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of ents) {
          if (isIgnoredDir(e.name)) continue;
          const p = path.join(dir, e.name);
          if (e.isDirectory()) await walk(p);
          else if (e.isFile() && isImageName(e.name)) {
            const st = await fs.stat(p).catch(() => null);
            if (st) {
              count++;
              bytes += st.size;
            }
          }
        }
      };
      await walk(r.base);
      return { id: r.id, label: r.label, writable: r.writable, count, bytes };
    })
  );
  const trash = await readManifest();
  return { roots: perRoot, trashCount: trash.items.length, trashBytes: trash.items.reduce((s, x) => s + x.size, 0), cacheBytes: await dirSize(CACHE_DIR) };
}

function dirSize(dir: string): Promise<number> {
  return (async () => {
    let total = 0;
    let ents;
    try {
      ents = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return 0;
    }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) total += await dirSize(p);
      else if (e.isFile()) total += (await fs.stat(p).catch(() => null))?.size ?? 0;
    }
    return total;
  })();
}
