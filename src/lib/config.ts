import path from "node:path";

/** 展示源目录，逗号分隔；仅在 roots.json 首次落盘时作为种子，之后由管理页「根目录」维护 */
export const GALLERY_DIRS = (process.env.GALLERY_DIRS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  // 路径来自部署环境变量而非请求输入，无越读风险；ignore 避免构建期把项目目录整体 trace 进产物
  .map((s) => path.resolve(/* turbopackIgnore: true */ s));

/** 显示根列表持久化文件：管理页的增删全部写入这里，作为唯一事实来源 */
export const ROOTS_FILE = path.join(process.cwd(), ".data", "roots.json");

/** 管理写操作（上传/重命名/移动/回收站）的根目录 */
export const UPLOAD_DIR = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads")
);

export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "";

export const CACHE_DIR = path.join(process.cwd(), ".cache", "thumbs");
export const TRASH_DIR = path.join(UPLOAD_DIR, ".trash");

export const IMAGE_EXTS = new Set([
  "jpg", "jpeg", "png", "webp", "gif", "avif", "heic", "heif", "bmp", "tif", "tiff", "svg",
]);

/** 缩略图最长边；小磁盘策略见规划 */
export const THUMB_MAX_EDGE = 480;
export const THUMB_CACHE_MAX_BYTES = 400 * 1024 * 1024;
/** 回收站双配额：容量超限或超龄自动清理 */
export const TRASH_MAX_BYTES = 1024 * 1024 * 1024;
export const TRASH_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export const MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", heic: "image/heic", heif: "image/heif",
  bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff", svg: "image/svg+xml",
};

export function extOf(name: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function isImageName(name: string): boolean {
  return IMAGE_EXTS.has(extOf(name));
}

/** 软件包式目录（macOS 相册库、应用包）不是用户图片，整棵跳过 */
export function isIgnoredDir(name: string): boolean {
  return name.startsWith(".") || name.endsWith(".photoslibrary") || name.endsWith(".app") || name.endsWith(".bundle");
}
