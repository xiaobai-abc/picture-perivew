import { fail, guard, json } from "@/lib/http";
import { saveUpload } from "@/lib/fsops";


export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const form = await req.formData();
    const root = String(form.get("root") ?? "up");
    const dir = String(form.get("dir") ?? "");
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    const saved: string[] = [];
    for (const f of files) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      saved.push(await saveUpload(root, dir, f.name, bytes));
    }
    return json({ ok: true, saved });
  } catch (e) {
    return fail(e);
  }
}
