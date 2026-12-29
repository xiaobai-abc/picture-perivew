import { renameItem } from "@/lib/fsops";
import { fail, guard, json } from "@/lib/http";


export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { root, rel, name } = await req.json();
    if (typeof root !== "string" || typeof rel !== "string" || typeof name !== "string") {
      return json({ error: "参数不完整" }, { status: 400 });
    }
    return json({ ok: true, rel: await renameItem(root, rel, name) });
  } catch (e) {
    return fail(e);
  }
}
