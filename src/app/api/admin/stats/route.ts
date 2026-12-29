import { fail, guard, json } from "@/lib/http";


export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { adminStats } = await import("@/lib/fsops");
    return json(await adminStats());
  } catch (e) {
    return fail(e);
  }
}
