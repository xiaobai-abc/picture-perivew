import { toTrash } from "@/lib/fsops";
import { fail, guard, json } from "@/lib/http";


/** 删除 = 移入回收站，可还原；物理清除只发生在回收站页 */
export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { root, rels } = await req.json();
    if (!Array.isArray(rels) || typeof root !== "string") {
      return json({ error: "参数不完整" }, { status: 400 });
    }
    for (const rel of rels) await toTrash(root, String(rel));
    return json({ ok: true, count: rels.length });
  } catch (e) {
    return fail(e);
  }
}
