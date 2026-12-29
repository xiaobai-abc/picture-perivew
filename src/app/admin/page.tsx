import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, tokenValid } from "@/lib/auth";
import { getRoots } from "@/lib/roots";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { AdminPanel } from "@/components/admin/AdminPanel";

// 读取 cookie 做登录判定，必须请求时渲染而非预渲染
export const instant = false;

export const metadata = { title: "管理" };

export default async function AdminPage() {
  if (!process.env.ADMIN_PASSWORD) redirect("/?noadmin=1");
  const store = await cookies();
  if (!tokenValid(store.get(AUTH_COOKIE)?.value ?? "")) return <AdminLogin />;
  const roots = await getRoots();
  return <AdminPanel roots={roots.map((r) => ({ id: r.id, label: r.label, writable: r.writable }))} />;
}
