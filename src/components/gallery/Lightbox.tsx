"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X, ChevronLeft, ChevronRight, Info, Download } from "lucide-react";
import { api, encodeRel, fmtBytes, fmtDate, type ExifInfo, type ImageItem } from "../api";
import { Badge } from "@/components/ui/badge";

export interface LbOpen {
  index: number;
  /** 点击的缩略图位置，用于 FLIP 放大动画 */
  rect?: DOMRect;
}

export function Lightbox({
  items,
  open,
  onClose,
  onNav,
}: {
  items: ImageItem[];
  open: LbOpen;
  onClose: () => void;
  onNav: (i: number, from: HTMLElement | null) => void;
}) {
  const index = open.index;
  const item = items[index];
  const [exif, setExif] = useState<ExifInfo | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [zoom, setZoom] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const flipDone = useRef(false);
  // 切换方向不能在读 render 期的 ref，改用 state 对比
  const [lastSeen, setLastSeen] = useState(index);
  const dir = index >= lastSeen ? 1 : -1;
  if (index !== lastSeen) setLastSeen(index);

  const go = useCallback(
    (i: number) => onNav((i + items.length) % items.length, imgRef.current),
    [onNav, items.length]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, go, index]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setExif(null);
    setZoom(false);
    if (item) api.exif(item.rootId, item.rel).then(setExif).catch(() => setExif(null));
  }, [item]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // FLIP：图片就绪后从缩略图原位放大到灯箱中心
  const onImgLoad = () => {
    const img = imgRef.current;
    const from = open.rect;
    if (flipDone.current || !img || !from) {
      flipDone.current = true;
      return;
    }
    flipDone.current = true;
    const to = img.getBoundingClientRect();
    const s = from.width / Math.max(to.width, 1);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    img.style.transition = "none";
    img.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
    img.style.transformOrigin = "center";
    requestAnimationFrame(() => {
      img.style.transition = "transform .42s cubic-bezier(.2,.8,.2,1)";
      img.style.transform = "";
    });
  };

  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm anim-lb-bg flex flex-col" onClick={onClose}>
      <div className="flex items-center gap-2 px-4 py-2.5 text-neutral-300 text-sm" onClick={(e) => e.stopPropagation()}>
        <span className="truncate max-w-[36vw]" title={item.rel}>{item.rel}</span>
        <span className="text-neutral-500 hidden sm:inline">{fmtBytes(item.size)}</span>
        <span className="text-neutral-500 hidden md:inline">{fmtDate(item.mtime)}</span>
        <span className="ml-auto text-neutral-400 tabular-nums">{index + 1} / {items.length}</span>
        <button className="p-2 rounded-full hover:bg-white/10 hover:text-white transition-colors" onClick={() => setShowInfo((v) => !v)} title="EXIF 信息">
          <Info size={18} />
        </button>
        <a
          className="p-2 rounded-full hover:bg-white/10 hover:text-white transition-colors"
          href={`/api/image/${item.rootId}/${encodeRel(item.rel)}`}
          download={item.name}
          title="下载原图"
          onClick={(e) => e.stopPropagation()}
        >
          <Download size={18} />
        </a>
        <button className="p-2 rounded-full hover:bg-white/10 hover:text-white transition-colors" onClick={onClose} title="关闭 (Esc)">
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center relative px-2 pb-4">
        <button
          className="absolute left-3 z-10 p-3 rounded-full bg-white/10 hover:bg-white/25 hover:scale-110 active:scale-95 text-white transition-all"
          onClick={(e) => { e.stopPropagation(); go(index - 1); }}
        >
          <ChevronLeft size={30} />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`${item.rootId}:${item.rel}`}
          ref={imgRef}
          src={item.url}
          alt={item.name}
          onLoad={onImgLoad}
          onClick={(e) => { e.stopPropagation(); setZoom((v) => !v); }}
          style={{ "--swap-dir": `${dir * 28}px` } as React.CSSProperties}
          className={`max-h-full max-w-full object-contain rounded-lg cursor-zoom-in anim-lb-swap ${zoom ? "!scale-150 cursor-zoom-out" : ""}`}
        />
        <button
          className="absolute right-3 z-10 p-3 rounded-full bg-white/10 hover:bg-white/25 hover:scale-110 active:scale-95 text-white transition-all"
          onClick={(e) => { e.stopPropagation(); go(index + 1); }}
        >
          <ChevronRight size={30} />
        </button>
        {showInfo && (
          <div
            className="absolute right-16 top-0 w-72 rounded-2xl bg-neutral-900/95 border border-neutral-700 p-4 text-xs text-neutral-300 space-y-1.5 anim-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm text-white mb-2 font-display">拍摄信息</div>
            <div>拍摄时间：{exif?.takenAt ? fmtDate(new Date(exif.takenAt).getTime()) : "无 EXIF"}</div>
            {exif?.camera && <div>相机：{exif.camera}</div>}
            {exif?.lens && <div>镜头：{exif.lens}</div>}
            {exif?.exposure?.fNumber != null && (
              <div>
                曝光：f/{String(exif.exposure.fNumber)} ·{" "}
                {exif.exposure.shutter ? (exif.exposure.shutter >= 1 ? `${exif.exposure.shutter}s` : `1/${Math.round(1 / (exif.exposure.shutter as number))}s`) : "-"} ·{" "}
                ISO {exif.exposure.iso ?? "-"}
              </div>
            )}
            {exif?.width && <div>尺寸：{exif.width} × {exif.height}</div>}
            {exif?.gps && (
              <div className="flex items-center gap-1 flex-wrap">
                GPS：
                <Badge variant="outline" className="text-[10px] cursor-pointer hover:bg-neutral-700">
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${exif.gps.lat}&mlon=${exif.gps.lng}#map=16/${exif.gps.lat}/${exif.gps.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {exif.gps.lat.toFixed(4)}, {exif.gps.lng.toFixed(4)}
                  </a>
                </Badge>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
