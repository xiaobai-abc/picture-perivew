import { emptyTrash, listTrash, purgeTrash, restoreTrash } from "@/lib/fsops";
import { fail, guard, json } from "@/lib/http";


export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    return json({ items: await listTrash() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { action, ids } = await req.json();
    if (action === "restore" && Array.isArray(ids)) {
      const restored = [];
      for (const id of ids) restored.push(await restoreTrash(String(id)));
      return json({ ok: true, restored });
    }
    if (action === "purge" && Array.isArray(ids)) {
      await purgeTrash(ids.map(String));
      return json({ ok: true });
    }
    if (action === "empty") {
      await emptyTrash();
      return json({ ok: true });
    }
    return json({ error: "未知操作" }, { status: 400 });
  } catch (e) {
    return fail(e);
  }
}
