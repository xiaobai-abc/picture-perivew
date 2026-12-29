import fs from "node:fs";
import { NextResponse } from "next/server";
import { isAuthed } from "./auth";
import { HttpError } from "./roots";

/** 管理路由统一守卫：未登录返回 401 响应，已登录返回 null */
export function guard(req: Request): NextResponse | null {
  return isAuthed(req)
    ? null
    : NextResponse.json({ error: "未登录" }, { status: 401 });
}

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  const msg = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: `服务内部错误: ${msg}` }, { status: 500 });
}

/** [rootId, ...relSegments] */
export function splitPath(segs: string[]): { rootId: string; rel: string } {
  const [rootId, ...rest] = segs;
  return { rootId, rel: rest.join("/") };
}

export function fileStreamResponse(abs: string, mime: string, cacheControl: string) {
  const st = fs.statSync(abs);
  const etag = `W/"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
  const stream = fs.createReadStream(abs);
  const body = new ReadableStream({
    start(controller) {
      stream.on("data", (c) => controller.enqueue(c));
      stream.on("end", () => controller.close());
      stream.on("error", (err) => controller.error(err));
    },
    cancel() {
      stream.destroy();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(st.size),
      ETag: etag,
      "Cache-Control": cacheControl,
    },
  });
}
