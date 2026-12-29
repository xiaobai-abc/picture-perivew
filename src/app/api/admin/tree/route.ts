import { fail, guard, json } from "@/lib/http";
import { dirTree } from "@/lib/fsops";
import { HttpError, getRoot } from "@/lib/roots";


export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const rootId = new URL(req.url).searchParams.get("root");
    if (!rootId) throw new HttpError(400, "缺少 root 参数");
    const root = await getRoot(rootId);
    return json({ root: { id: root.id, writable: root.writable }, dirs: await dirTree(rootId) });
  } catch (e) {
    return fail(e);
  }
}
