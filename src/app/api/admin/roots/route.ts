import fsSync from "node:fs";
import { fail, guard, json } from "@/lib/http";
import { addRootDir, getRoots, removeRootDir } from "@/lib/roots";

export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const roots = await getRoots();
    // missing：目录暂时不可达（如外置盘未挂载），前端只做提示不隐藏根
    return json({ roots: roots.map((r) => ({ ...r, missing: !fsSync.existsSync(r.base) })) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => ({}))) as { path?: string };
    const root = await addRootDir(String(body.path ?? ""));
    return json({ ok: true, root });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => ({}))) as { id?: string };
    await removeRootDir(String(body.id ?? ""));
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
