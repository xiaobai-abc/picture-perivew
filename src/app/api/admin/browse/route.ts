import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { fail, guard, json } from "@/lib/http";
import { HttpError } from "@/lib/roots";

/** 管理端目录浏览：登录后可见服务所在文件系统的任意目录，故不做路径白名单；隐藏点开头目录降噪 */
export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const raw = new URL(req.url).searchParams.get("path")?.trim() || os.homedir();
    const abs = path.resolve(/* turbopackIgnore: true */ raw);
    let real: string;
    try {
      real = fsSync.realpathSync(abs);
    } catch {
      throw new HttpError(400, `目录不存在：${abs}`);
    }
    if (!fsSync.statSync(real).isDirectory()) throw new HttpError(400, `不是目录：${abs}`);
    const dirs: { name: string; path: string }[] = [];
    for (const e of fsSync.readdirSync(real, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const child = path.join(real, e.name);
      let isDir = e.isDirectory();
      if (!isDir && e.isSymbolicLink()) {
        try {
          isDir = fsSync.statSync(child).isDirectory();
        } catch { /* 悬空链接跳过 */ }
      }
      if (isDir) dirs.push({ name: e.name, path: child });
    }
    dirs.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    const parent = path.dirname(real);
    return json({ path: real, parent: parent === real ? null : parent, dirs });
  } catch (e) {
    return fail(e);
  }
}
