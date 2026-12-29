import { extOf } from "@/lib/config";
import { fail, json } from "@/lib/http";
import { listDirs, listImages } from "@/lib/scan";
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
    const offset = Math.max(0, Number(q.get("offset") ?? 0) || 0);
    const limit = Math.min(500, Math.max(1, Number(q.get("limit") ?? 120) || 120));

    let items = await listImages(rootId, dir, recursive);
    if (ext) items = items.filter((i) => extOf(i.name) === ext.toLowerCase());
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
    const page = items.slice(offset, offset + limit).map((i) => ({
      ...i,
      url: `/api/image/${i.rootId}/${i.rel.split("/").map(encodeURIComponent).join("/")}`,
      thumb: `/api/thumb/${i.rootId}/${i.rel.split("/").map(encodeURIComponent).join("/")}`,
    }));
    const dirs = recursive || dir ? await listDirs(rootId, dir).catch(() => []) : await listDirs(rootId, "");
    return json({ items: page, dirs, total, offset });
  } catch (e) {
    return fail(e);
  }
}
