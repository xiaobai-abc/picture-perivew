# Picture Preview

纯图片展示 + 管理服务。**文件系统就是数据库**：往图片目录丢文件，刷新页面即出现，无需重建或同步。

## 本地开发

```bash
bun install
bun run dev        # http://localhost:3000
```

配置在 `.env.local`：

| 变量 | 说明 |
|---|---|
| `GALLERY_DIRS` | 展示源目录，逗号分隔，**只读**（写操作一律 403） |
| `UPLOAD_DIR` | 管理写操作根目录（上传/重命名/移动/回收站/规整） |
| `ADMIN_PASSWORD` | 管理页口令；未设置时管理功能整体关闭 |

## 功能

- **画廊**（`/`）：瀑布流 + 懒加载，目录导航 / 全根平铺，排序，灯箱（←/→/ESC、EXIF、GPS 链接、下载）；页签切回自动感知新图
- **管理**（`/admin`）：口令登录；上传（拖拽，重名自动加序号）、批量重命名/移动、删除进回收站（可还原/清除，7 天或 1GB 自动清理）、按 EXIF 拍摄时间 `YYYY/MM` 规整（先预览后执行）、全库重复检测（只读目录仅报告不动文件）、存储统计

## 对外随机图接口（`/api/random`）

无鉴权、跨域放开（`Access-Control-Allow-Origin: *`），供外部站点（如主站）挂载随机图；随机范围为当前全部图库根。

| 用法 | 说明 |
|---|---|
| `GET /api/random` | JSON：`{ url, rootId, rel, name }`，`url` 为相对路径，外部拼上图廊域名使用 |
| `GET /api/random?redirect=1` | 302 跳转到随机原图，可直接当图地址用 |
| `GET /api/random?redirect=1&thumb=1` | 同上，跳 480w WebP 缩略图，适合小展示位 |

```html
<img src="https://picture.go.altare.global/api/random?redirect=1&thumb=1">
```

响应带 `Cache-Control: no-store`：每次请求重新随机；图本体沿用 `/api/image|thumb` 自身的短缓存 + ETag。

## 小磁盘（15GB）策略

- 缩略图统一 WebP（480w，约 20–50KB/张），磁盘缓存上限 400MB，LRU 自动裁剪（`.cache/thumbs/`）
- 回收站双配额：1GB 或 7 天，先到先清
- 无数据库、无原图副本；删缓存目录即可全部重建

## 服务器部署

```bash
bun install
GALLERY_DIRS=/srv/pictures UPLOAD_DIR=/srv/pictures ADMIN_PASSWORD='xxx' bun run build
GALLERY_DIRS=/srv/pictures UPLOAD_DIR=/srv/pictures ADMIN_PASSWORD='xxx' bun run start
```

服务器上两个目录指向同一棵树时，管理功能对全库可用（与本地"展示只读、上传另存"相反，这是设计使然）。

systemd 示例：

```ini
[Service]
WorkingDirectory=/opt/picture-preview
Environment=GALLERY_DIRS=/srv/pictures
Environment=UPLOAD_DIR=/srv/pictures
Environment=ADMIN_PASSWORD=xxx
ExecStart=/usr/local/bin/bun run start
Restart=always
```
