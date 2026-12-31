import sharp from "sharp";
import { extOf } from "@/lib/config";
import { fail, json } from "@/lib/http";
import { listDirs, listImages, resolveImageAbs } from "@/lib/scan";
import { HttpError } from "@/lib/roots";


export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    const rootId = q.get("root");
    if (!rootId) throw new HttpError(400, "缺少 root 参数");
    const dir = q.get("dir") ?? "";
    const recursive = q.get("recursive") === "1";
    const sort = q.get("sort") ?? "time";
    const ext = q.get("ext");
    const random = q.get("random") === "1";
    const offset = Math.max(0, Number(q.get("offset") ?? 0) || 0);
    const limit = Math.min(500, Math.max(1, Number(q.get("limit") ?? 120) || 120));

    let items = await listImages(rootId, dir, recursive);
    if (ext) items = items.filter((i) => extOf(i.name) === ext.toLowerCase());
    if (random) {
      // 随机一屏：全库洗牌后只取首页，排序与翻页在此模式下无意义
      const pool = items;
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      items = pool.slice(0, limit);
    } else
    switch (sort) {
      case "name":
        items.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
        break;
      case "size":
        items.sort((a, b) => b.size - a.size);
        break;
      case "oldest":
        items.sort((a, b) => a.mtime - b.mtime);
        break;
      default:
        items.sort((a, b) => b.mtime - a.mtime);
    }
    const total = items.length;
    // 只对当前页做原图尺寸探测：metadata 仅读文件头不解码，供两端对齐排版与灯箱预定位使用
    const page = await Promise.all(
      items.slice(offset, offset + limit).map(async (i) => {
        let w: number | null = null;
        let h: number | null = null;
        try {
          const { abs } = await resolveImageAbs(i.rootId, i.rel);
          const md = await sharp(abs, { sequentialRead: true }).metadata();
          w = md.width ?? null;
          h = md.height ?? null;
        } catch { /* 尺寸读不到时前端回退默认比例 */ }
        return {
          ...i,
          w,
          h,
          url: `/api/image/${i.rootId}/${i.rel.split("/").map(encodeURIComponent).join("/")}`,
          thumb: `/api/thumb/${i.rootId}/${i.rel.split("/").map(encodeURIComponent).join("/")}`,
        };
      })
    );
    const dirs = random ? [] : recursive || dir ? await listDirs(rootId, dir).catch(() => []) : await listDirs(rootId, "");
    return json({ items: page, dirs, total, offset });
  } catch (e) {
    return fail(e);
  }
}
