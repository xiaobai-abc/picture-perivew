import fs from "node:fs/promises";
import { THUMB_MAX_EDGE } from "@/lib/config";
import { fail, splitPath } from "@/lib/http";
import { resolveImageAbs } from "@/lib/scan";
import { getThumb } from "@/lib/thumb";


export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const { rootId, rel } = splitPath(await ctx.params.then((p) => p.path));
    const { abs } = await resolveImageAbs(rootId, rel);
    const st = await fs.stat(abs).catch(() => null);
    if (!st?.isFile()) return Response.json({ error: "文件不存在" }, { status: 404 });
    const edge = Math.min(1920, Math.max(64, Number(new URL(req.url).searchParams.get("w") ?? THUMB_MAX_EDGE) || THUMB_MAX_EDGE));
    const { bytes, mime, passthrough } = await getThumb(abs, st.mtimeMs, edge);
    return new Response(bytes as unknown as BodyInit, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": passthrough ? "private, max-age=60" : "private, max-age=86400",
        ETag: `"${Math.round(st.mtimeMs).toString(36)}-${edge}"`,
      },
    });
  } catch (e) {
    return fail(e);
  }
}
