import { fail, json } from "@/lib/http";
import { listImages } from "@/lib/scan";
import { getRoots, HttpError } from "@/lib/roots";

/**
 * 对外随机图接口（供主站等外部页面挂载，无鉴权 + CORS 放开，详见 README「对外随机图接口」）：
 * 随机池为全部图库根的递归图片，根不可达自动跳过。
 * - 默认返回 JSON `{ url, rootId, rel, name }`，url 为本站相对路径，外部拼上图廊域名即可访问
 * - ?redirect=1：302 到图本体，可直接写进 <img src>（Location 用相对路径，避免反代下拼错域名/协议）
 * - ?thumb=1：改用 480w WebP 缩略图，适合小尺寸展示位，可与 redirect 组合
 */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    // 根不可达（如外置盘未挂载）时按空池跳过，不让单个根拖垮整个接口
    const pools = await Promise.all(
      (await getRoots()).map((r) => listImages(r.id, "", true).catch(() => []))
    );
    const items = pools.flat();
    if (!items.length) throw new HttpError(404, "图库为空");
    const pick = items[Math.floor(Math.random() * items.length)];
    const rel = pick.rel.split("/").map(encodeURIComponent).join("/");
    const url = `/api/${q.get("thumb") === "1" ? "thumb" : "image"}/${pick.rootId}/${rel}`;
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store", // 随机结果不可缓存，否则主站永远拿到同一张
    };
    if (q.get("redirect") === "1") return new Response(null, { status: 302, headers: { ...headers, Location: url } });
    return json({ url, rootId: pick.rootId, rel: pick.rel, name: pick.name }, { headers });
  } catch (e) {
    return fail(e);
  }
}
