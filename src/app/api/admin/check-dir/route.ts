import fsSync from "node:fs";
import { fail, guard, json } from "@/lib/http";
import { isIgnoredDir } from "@/lib/config";
import { expandUserPath, HttpError } from "@/lib/roots";
import { walkDir } from "@/lib/scan";

/**
 * 管理页路径校验：只回 realpath 与数量（图片张数/直接子目录数），
 * 刻意不列目录名——避免退化成文件系统浏览器（替代已删除的 /api/admin/browse）
 */
export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const raw = new URL(req.url).searchParams.get("path")?.trim() ?? "";
    if (!raw) throw new HttpError(400, "路径不能为空");
    const abs = expandUserPath(raw);
    let real: string;
    try {
      real = fsSync.realpathSync(abs);
    } catch {
      throw new HttpError(400, `目录不存在：${abs}`);
    }
    if (!fsSync.statSync(real).isDirectory()) throw new HttpError(400, `不是目录：${abs}`);
    const acc: string[] = [];
    await walkDir(real, "", acc);
    let subdirs = 0;
    for (const e of fsSync.readdirSync(real, { withFileTypes: true })) {
      if (e.isDirectory() && !isIgnoredDir(e.name)) subdirs++;
    }
    return json({ path: real, images: acc.length, subdirs });
  } catch (e) {
    return fail(e);
  }
}
