import fs from "node:fs/promises";
import path from "node:path";
import { isIgnoredDir, isImageName } from "./config";
import { HttpError, ensureInside, getRoot, safeResolveAbs } from "./roots";

export interface ImageEntry {
  rootId: string;
  /** 相对所属根目录的路径，含子目录 */
  rel: string;
  name: string;
  size: number;
  /** 文件修改时间，epoch ms */
  mtime: number;
}

export interface DirEntry {
  name: string;
  count: number;
}

/** 递归收集 rel 前缀下的图片相对路径；跳过忽略目录，不跟随符号链接目录 */
export async function walkDir(base: string, prefix: string, out: string[]) {
  let ents;
  try {
    ents = await fs.opendir(base);
  } catch {
    return;
  }
  for await (const e of ents) {
    if (isIgnoredDir(e.name)) continue; // 隐藏目录、相册库等软件包（含 .trash）不进画廊
    if (e.isDirectory()) {
      await walkDir(path.join(base, e.name), `${prefix}${e.name}/`, out);
    } else if (e.isFile() && isImageName(e.name)) {
      out.push(`${prefix}${e.name}`);
    }
  }
}

async function resolveDirAbs(rootId: string, relDir: string): Promise<{ abs: string; rootId: string }> {
  const r = await getRoot(rootId);
  const abs = safeResolveAbs(r, relDir);
  if (!abs) throw new HttpError(400, "非法路径");
  return { abs, rootId: r.id };
}

/** 列出某根目录下 relDir 的图片；recursive=true 时平铺整棵子树 */
export async function listImages(
  rootId: string,
  relDir: string,
  recursive: boolean
): Promise<ImageEntry[]> {
  const { abs: absDir, rootId: rid } = await resolveDirAbs(rootId, relDir);
  const rels: string[] = [];
  if (recursive) {
    await walkDir(absDir, "", rels);
  } else {
    const ents = await fs.readdir(absDir, { withFileTypes: true }).catch(() => []);
    for (const e of ents) {
      if (!isIgnoredDir(e.name) && e.isFile() && isImageName(e.name)) rels.push(e.name);
    }
  }

  const out: ImageEntry[] = [];
  await Promise.all(
    rels.map(async (rel) => {
      try {
        const st = await fs.stat(path.join(absDir, rel));
        if (!st.isFile()) return;
        out.push({
          rootId: rid,
          rel: relDir ? `${relDir.replace(/\/+$/, "")}/${rel}` : rel,
          name: path.basename(rel),
          size: st.size,
          mtime: st.mtimeMs,
        });
      } catch { /* 扫描期间文件被移走，跳过 */ }
    })
  );
  return out;
}

/** 列出 relDir 下的直接子目录及各自图片数（递归计数） */
export async function listDirs(rootId: string, relDir: string): Promise<DirEntry[]> {
  const { abs: absDir } = await resolveDirAbs(rootId, relDir);
  const ents = await fs.readdir(absDir, { withFileTypes: true }).catch(() => []);
  const dirs = ents.filter((e) => e.isDirectory() && !isIgnoredDir(e.name)).map((e) => e.name);
  const counts = await Promise.all(
    dirs.map(async (name) => {
      const acc: string[] = [];
      await walkDir(path.join(absDir, name), "", acc);
      return { name, count: acc.length };
    })
  );
  return counts.sort((a, b) => a.name.localeCompare(b.name));
}

/** 解析单张图片的绝对路径并确认在根内 */
export async function resolveImageAbs(rootId: string, rel: string): Promise<{ abs: string; root: Awaited<ReturnType<typeof getRoot>> }> {
  const r = await getRoot(rootId);
  const abs = safeResolveAbs(r, rel);
  if (!abs) throw new HttpError(400, "非法路径");
  if (!(await ensureInside(r, abs))) throw new HttpError(400, "路径越界");
  return { abs, root: r };
}
