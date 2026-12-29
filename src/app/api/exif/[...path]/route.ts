import { readExif } from "@/lib/exif";
import { fail, json, splitPath } from "@/lib/http";


export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const { rootId, rel } = splitPath(await ctx.params.then((p) => p.path));
    return json(await readExif(rootId, rel));
  } catch (e) {
    return fail(e);
  }
}
