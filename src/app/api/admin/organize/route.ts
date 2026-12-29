import { planOrganize } from "@/lib/fsops";
import { fail, guard, json } from "@/lib/http";


/** dryRun=true 返回预览清单，确认后再执行 */
export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { root, rels, dryRun } = await req.json();
    if (!Array.isArray(rels) || typeof root !== "string") {
      return json({ error: "参数不完整" }, { status: 400 });
    }
    const plans = await planOrganize(root, rels.map(String), dryRun !== false);
    return json({ ok: true, dryRun: dryRun !== false, plans });
  } catch (e) {
    return fail(e);
  }
}
