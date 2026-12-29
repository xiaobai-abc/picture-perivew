import { isAuthed } from "@/lib/auth";
import { fail, json } from "@/lib/http";
import { getRoots } from "@/lib/roots";


export async function GET(req: Request) {
  try {
    const roots = await getRoots();
    return json({
      roots: roots.map((r) => ({ id: r.id, label: r.label, writable: r.writable })),
      authed: isAuthed(req),
    });
  } catch (e) {
    return fail(e);
  }
}
