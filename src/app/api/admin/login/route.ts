import { AUTH_COOKIE, checkPassword, makeAdminCookieValue } from "@/lib/auth";
import { fail, json } from "@/lib/http";


export async function POST(req: Request) {
  try {
    const { password } = await req.json().catch(() => ({}));
    if (typeof password !== "string" || !checkPassword(password)) {
      return json({ error: "口令错误" }, { status: 401 });
    }
    return json(
      { ok: true },
      {
        headers: {
          "Set-Cookie": `${AUTH_COOKIE}=${makeAdminCookieValue()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`,
        },
      }
    );
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE() {
  return json(
    { ok: true },
    { headers: { "Set-Cookie": `${AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` } }
  );
}
