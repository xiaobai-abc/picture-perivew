import { moveItem } from "@/lib/fsops";
import { fail, guard, json } from "@/lib/http";


export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { root, rels, destDir } = await req.json();
    if (!Array.isArray(rels) || typeof root !== "string" || typeof destDir !== "string") {
      return json({ error: "参数不完整" }, { status: 400 });
    }
    const moved = [];
    for (const rel of rels) moved.push(await moveItem(root, String(rel), destDir));
    return json({ ok: true, moved });
  } catch (e) {
    return fail(e);
  }
}
