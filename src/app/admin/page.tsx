import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, tokenValid } from "@/lib/auth";
import { getRoots } from "@/lib/roots";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { AdminPanel } from "@/components/admin/AdminPanel";

// 登录判定依赖 cookie，必须请求时渲染；instant=false 只关闭导航校验，不禁用预渲染
export const instant = false;

export const metadata = { title: "管理" };

export default async function AdminPage() {
  // cookies() 必须先于口令判断 await：请求时渲染靠它标记；若先走 redirect，
  // 构建期预渲染会在空口令下把跳转固化成静态 307，运行时再配口令也进不去
  const store = await cookies();
  if (!process.env.ADMIN_PASSWORD) redirect("/?noadmin=1");
  if (!tokenValid(store.get(AUTH_COOKIE)?.value ?? "")) return <AdminLogin />;
  const roots = await getRoots();
  return <AdminPanel roots={roots.map((r) => ({ id: r.id, label: r.label, writable: r.writable }))} />;
}
