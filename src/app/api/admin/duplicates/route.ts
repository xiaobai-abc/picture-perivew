import { fail, guard, json } from "@/lib/http";


export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { findDuplicates } = await import("@/lib/fsops");
    return json({ groups: await findDuplicates() });
  } catch (e) {
    return fail(e);
  }
}
