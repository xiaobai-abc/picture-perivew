import { MIME, extOf } from "@/lib/config";
import { fail, fileStreamResponse, splitPath } from "@/lib/http";
import { resolveImageAbs } from "@/lib/scan";


export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const { rootId, rel } = splitPath(await ctx.params.then((p) => p.path));
    const { abs } = await resolveImageAbs(rootId, rel);
    const mime = MIME[extOf(abs)] ?? "application/octet-stream";
    // 图片内容随目录变化，短缓存 + ETag 协商，保证新图立即可见
    return fileStreamResponse(abs, mime, "private, max-age=60");
  } catch (e) {
    return fail(e);
  }
}
