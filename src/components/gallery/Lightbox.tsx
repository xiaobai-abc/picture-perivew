"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { X, ChevronLeft, ChevronRight, Info, Download } from "lucide-react";
import { api, encodeRel, fmtBytes, fmtDate, type ExifInfo, type ImageItem } from "../api";
import { Badge } from "@/components/ui/badge";

export interface LbOpen {
  index: number;
  /** 当前页对应的缩略图 <img>，FLIP 飞入/飞回的锚点；缩略图未挂载时为 null，退化为淡入淡出 */
  origin: HTMLImageElement | null;
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 在舞台矩形内按图片长宽比算出最大适配框（缩略图与原图同为 fit:inside 生成，比例一致） */
function fitBox(w: number, h: number, ar: number) {
  let dw = w;
  let dh = w / ar;
  if (dh > h) {
    dh = h;
    dw = h * ar;
  }
  return { dw, dh };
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
  onNav: (i: number) => void;
}) {
  const index = open.index;
  const item = items[index];
  const [exif, setExif] = useState<ExifInfo | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [zoom, setZoom] = useState(false);
  // 灯箱先播已缓存的缩略图（放大后略糊），原图解码完成且飞行动画结束后再替换，避免大图解码/重排打断动画
  const [fullSrc, setFullSrc] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const first = useRef(true);
  const lastIndex = useRef(index);
  const animDone = useRef(false);
  const queueFull = useRef<() => void>(() => {});
  const curUrl = useRef("");

  const go = useCallback((i: number) => onNav((i + items.length) % items.length), [onNav, items.length]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setExif(null);
    setZoom(false);
    setFullSrc(null);
    if (!item) return;
    api.exif(item.rootId, item.rel).then(setExif).catch(() => setExif(null));
    animDone.current = false;
    curUrl.current = item.url;
    let ready = false;
    const pre = new Image();
    pre.onload = () => {
      ready = true;
      if (animDone.current && curUrl.current === item.url) setFullSrc(item.url);
    };
    pre.src = item.url;
    queueFull.current = () => {
      animDone.current = true;
      if (ready && curUrl.current === item.url) setFullSrc(item.url);
    };
  }, [item]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // 把 img 盒子直接钉死为最终显示尺寸：尺寸只由舞台和长宽比决定，与图片是否加载完无关
  const applyDims = useCallback(() => {
    const img = imgRef.current;
    const stage = stageRef.current;
    if (!img || !stage) return;
    const origin = open.origin;
    const ar = item?.w && item.h
      ? item.w / item.h
      : origin && origin.naturalWidth >= 2
        ? origin.naturalWidth / origin.naturalHeight
        : img.naturalWidth >= 2 ? img.naturalWidth / img.naturalHeight : 0;
    if (!ar) return;
    const box = stage.getBoundingClientRect();
    const { dw, dh } = fitBox(box.width, box.height, ar);
    gsap.set(img, { width: dw, height: dh });
  }, [item, open.origin]);

  // 打开：背景淡入 + 图片从缩略图原位 FLIP 放大到居中（只动 transform，不碰布局）
  useLayoutEffect(() => {
    const bg = bgRef.current;
    const img = imgRef.current;
    if (!bg || !img) return;
    applyDims();
    const origin = open.origin;
    const noAnim = reduced() || !origin?.isConnected || !origin.getBoundingClientRect().width;
    if (noAnim) {
      gsap.set(bg, { opacity: 1 });
      queueFull.current();
      return;
    }
    const fly = () => {
      const from = origin.getBoundingClientRect();
      const to = img.getBoundingClientRect();
      if (!from.width || !to.width) {
        gsap.to(bg, { opacity: 1, duration: 0.25 });
        queueFull.current();
        return;
      }
      const s = from.width / to.width;
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      gsap.set(img, { x: dx, y: dy, scale: s });
      gsap.to(bg, { opacity: 1, duration: 0.22, ease: "power2.out" });
      gsap.to(img, { x: 0, y: 0, scale: 1, duration: 0.32, ease: "power3.out", onComplete: () => queueFull.current() });
    };
    if (img.style.width || img.complete) fly();
    else img.addEventListener("load", () => { applyDims(); fly(); }, { once: true });
    const chrome = rootRef.current?.querySelectorAll("[data-lb-chrome]");
    if (chrome?.length) {
      gsap.fromTo(chrome, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.28, stagger: 0.04, delay: 0.1, ease: "power2.out", clearProps: "y" });
    }
    // 仅挂载时播一次开启动画，origin 取首帧值即可
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 切换：img 盒子尺寸已钉死，新缩略图直接侧滑淡入，不存在先小后大的跳变
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      lastIndex.current = index;
      return;
    }
    const img = imgRef.current;
    if (!img) return;
    applyDims();
    const dir = index >= lastIndex.current ? 1 : -1;
    lastIndex.current = index;
    if (reduced()) {
      queueFull.current();
      return;
    }
    const slide = () =>
      gsap.fromTo(img, { opacity: 0, x: dir * 64 }, { opacity: 1, x: 0, duration: 0.24, ease: "power2.out", clearProps: "x", onComplete: () => queueFull.current() });
    if (img.style.width || img.complete) slide();
    else img.addEventListener("load", () => { applyDims(); slide(); }, { once: true });
    // img 元素随 key 重建，无需额外依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  // 关闭：FLIP 飞回缩略图原位，背景同步淡出，落位后才卸载
  const requestClose = useCallback(() => {
    const bg = bgRef.current;
    const img = imgRef.current;
    const origin = open.origin;
    const to = origin?.isConnected ? origin.getBoundingClientRect() : null;
    if (closing.current) return;
    if (reduced() || !bg || !img || !to?.width) {
      onClose();
      return;
    }
    closing.current = true;
    gsap.set(rootRef.current, { pointerEvents: "none" });
    const from = img.getBoundingClientRect();
    const s = to.width / from.width;
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    gsap.to(img, { x: dx, y: dy, scale: s, duration: 0.34, ease: "power3.inOut", onComplete: onClose });
    gsap.to(bg, { opacity: 0, duration: 0.34, ease: "power2.inOut" });
    const chrome = rootRef.current?.querySelectorAll("[data-lb-chrome]");
    if (chrome?.length) gsap.to(chrome, { opacity: 0, duration: 0.16, ease: "power2.in" });
  }, [onClose, open.origin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose, go, index]);

  // 灯箱打开期间窗口变化时重钉尺寸
  useEffect(() => {
    window.addEventListener("resize", applyDims);
    return () => window.removeEventListener("resize", applyDims);
  }, [applyDims]);

  const toggleZoom = () => {
    const nv = !zoom;
    setZoom(nv);
    const img = imgRef.current;
    if (!img) return;
    gsap.to(img, { scale: nv ? 1.5 : 1, duration: reduced() ? 0 : 0.3, ease: "power3.out" });
  };

  if (!item) return null;
  const src = fullSrc ?? item.thumb;

  return (
    <div ref={rootRef} className="fixed inset-0 z-50 flex flex-col" onClick={requestClose}>
      <div ref={bgRef} className="absolute inset-0 bg-black/95" style={{ opacity: 0 }} />
      <div data-lb-chrome className="relative flex items-center gap-2 px-4 py-2.5 text-neutral-300 text-sm" onClick={(e) => e.stopPropagation()}>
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
        <button className="p-2 rounded-full hover:bg-white/10 hover:text-white transition-colors" onClick={requestClose} title="关闭 (Esc)">
          <X size={18} />
        </button>
      </div>
      <div className="relative flex-1 min-h-0 px-2 pb-4">
        <div ref={stageRef} className="relative h-full flex items-center justify-center">
          <button
            data-lb-chrome
            className="absolute left-1 z-10 p-3 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white transition-all"
            onClick={(e) => { e.stopPropagation(); go(index - 1); }}
          >
            <ChevronLeft size={30} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`${item.rootId}:${item.rel}`}
            ref={imgRef}
            src={src}
            alt={item.name}
            onClick={(e) => { e.stopPropagation(); toggleZoom(); }}
            className="max-h-full max-w-full object-contain rounded-lg cursor-zoom-in will-change-transform"
          />
          <button
            data-lb-chrome
            className="absolute right-1 z-10 p-3 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white transition-all"
            onClick={(e) => { e.stopPropagation(); go(index + 1); }}
          >
            <ChevronRight size={30} />
          </button>
          {showInfo && (
            <div
              data-lb-chrome
              className="absolute right-14 top-0 w-72 rounded-2xl bg-neutral-900/95 border border-neutral-700 p-4 text-xs text-neutral-300 space-y-1.5"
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
    </div>
  );
}
