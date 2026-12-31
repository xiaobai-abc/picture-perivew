export interface RootInfo {
  id: string;
  label: string;
  writable: boolean;
}

export interface AdminRootInfo extends RootInfo {
  /** 根目录绝对路径，仅管理接口返回 */
  base: string;
  /** 目录当前不可达（如外置盘未挂载） */
  missing: boolean;
}

export interface BrowseResult {
  /** 服务端 realpath 后的当前目录 */
  path: string;
  /** 上级目录，已到文件系统根时为 null */
  parent: string | null;
  dirs: { name: string; path: string }[];
}

export interface ImageItem {
  rootId: string;
  rel: string;
  name: string;
  size: number;
  mtime: number;
  /** 原图像素尺寸，服务端读不到文件头时为 null */
  w: number | null;
  h: number | null;
  url: string;
  thumb: string;
}

export interface DirInfo {
  name: string;
  count: number;
}

export interface ImagesResult {
  items: ImageItem[];
  dirs: DirInfo[];
  total: number;
  offset: number;
}

export interface TrashItem {
  id: string;
  name: string;
  orig: string;
  size: number;
  deletedAt: number;
}

export interface DupGroup {
  size: number;
  files: { rootId: string; rel: string }[];
}

export interface OrganizePlan {
  from: string;
  to: string;
  dateSource: "exif" | "mtime";
}

export interface Stats {
  roots: { id: string; label: string; writable: boolean; count: number; bytes: number }[];
  trashCount: number;
  trashBytes: number;
  cacheBytes: number;
}

export interface ExifInfo {
  takenAt: string | null;
  camera: string | null;
  lens: string | null;
  exposure: { fNumber?: number; shutter?: number; iso?: number; focal?: number } | null;
  width: number | null;
  height: number | null;
  gps: { lat: number; lng: number } | null;
  size: number | null;
  mtime: number | null;
  ext: string;
}

async function j<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({} as T));
  if (!r.ok) throw new Error((d as { error?: string }).error ?? `请求失败 ${r.status}`);
  return d as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export function encodeRel(rel: string): string {
  return rel.split("/").map(encodeURIComponent).join("/");
}

export const api = {
  roots: () => j<{ roots: RootInfo[]; authed: boolean }>("/api/roots"),
  images: (p: { root: string; dir?: string; recursive?: boolean; sort?: string; ext?: string; random?: boolean; offset?: number; limit?: number }) => {
    const q = new URLSearchParams({ root: p.root });
    if (p.dir) q.set("dir", p.dir);
    if (p.recursive) q.set("recursive", "1");
    if (p.sort) q.set("sort", p.sort);
    if (p.ext) q.set("ext", p.ext);
    if (p.random) q.set("random", "1");
    q.set("offset", String(p.offset ?? 0));
    q.set("limit", String(p.limit ?? 120));
    return j<ImagesResult>(`/api/images?${q}`);
  },
  exif: (root: string, rel: string) => j<ExifInfo>(`/api/exif/${root}/${encodeRel(rel)}`),
  tree: (root: string) => j<{ root: RootInfo; dirs: string[] }>(`/api/admin/tree?root=${encodeURIComponent(root)}`),
  login: (password: string) => j<{ ok: boolean }>("/api/admin/login", jsonInit("POST", { password })),
  logout: () => j<{ ok: boolean }>("/api/admin/login", { method: "DELETE" }),
  upload: (root: string, dir: string, files: File[], onProgress?: (pct: number) => void) =>
    new Promise<{ ok: boolean; saved: string[] }>((resolve, reject) => {
      const fd = new FormData();
      fd.append("root", root);
      fd.append("dir", dir);
      for (const f of files) fd.append("files", f, f.name);
      // fetch 上传拿不到进度，用 XHR
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/upload");
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        try {
          const d = JSON.parse(xhr.responseText);
          if (xhr.status < 400) resolve(d);
          else reject(new Error(d.error ?? `上传失败 ${xhr.status}`));
        } catch {
          reject(new Error(`上传失败 ${xhr.status}`));
        }
      };
      xhr.onerror = () => reject(new Error("网络错误"));
      xhr.send(fd);
    }),
  rename: (root: string, rel: string, name: string) => j<{ rel: string }>("/api/admin/rename", jsonInit("POST", { root, rel, name })),
  move: (root: string, rels: string[], destDir: string) => j<{ moved: string[] }>("/api/admin/move", jsonInit("POST", { root, rels, destDir })),
  del: (root: string, rels: string[]) => j<{ count: number }>("/api/admin/delete", jsonInit("POST", { root, rels })),
  organize: (root: string, rels: string[], dryRun: boolean) =>
    j<{ plans: OrganizePlan[] }>("/api/admin/organize", jsonInit("POST", { root, rels, dryRun })),
  duplicates: () => j<{ groups: DupGroup[] }>("/api/admin/duplicates"),
  stats: () => j<Stats>("/api/admin/stats"),
  adminRoots: () => j<{ roots: AdminRootInfo[] }>("/api/admin/roots"),
  browse: (p?: string) => j<BrowseResult>(`/api/admin/browse${p ? `?path=${encodeURIComponent(p)}` : ""}`),
  addRoot: (p: string) => j<{ ok: boolean }>("/api/admin/roots", jsonInit("POST", { path: p })),
  removeRoot: (id: string) => j<{ ok: boolean }>("/api/admin/roots", jsonInit("DELETE", { id })),
  trashList: () => j<{ items: TrashItem[] }>("/api/admin/trash"),
  trashAction: (action: "restore" | "purge" | "empty", ids?: string[]) =>
    j<Record<string, unknown>>("/api/admin/trash", jsonInit("POST", { action, ids })),
};

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleString("zh-CN", { hour12: false });
}
