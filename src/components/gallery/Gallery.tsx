"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Folder, Images, Settings2, Layers, Grid3x3, Rows3, GalleryVerticalEnd, Shuffle, RefreshCw } from "lucide-react";
import { api, type DirInfo, type ImageItem, type RootInfo } from "../api";
import { Lightbox, type LbOpen } from "./Lightbox";
import { ThemeToggle } from "../ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GlassSelect } from "@/components/ui/glass-select";
import { toast } from "sonner";

const PAGE = 90;

const SORTS = [
  { value: "time", label: "最新优先" },
  { value: "oldest", label: "最早优先" },
  { value: "name", label: "按名称" },
  { value: "size", label: "按大小" },
];

type View = "masonry" | "grid" | "justified";
const VIEW_KEY = "pp-view";
const VIEWS: { value: View; label: string; icon: React.ReactNode }[] = [
  { value: "masonry", label: "瀑布流", icon: <GalleryVerticalEnd size={16} /> },
  { value: "grid", label: "方格", icon: <Grid3x3 size={16} /> },
  { value: "justified", label: "两端对齐", icon: <Rows3 size={16} /> },
];

/** 头部控件统一的玻璃胶囊外观 */
const pill = "h-10 rounded-full border border-input/50 bg-input/15 text-sm text-foreground/90 transition-colors hover:border-primary/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 outline-none";

const GAP = 10;
const arOf = (it: ImageItem) => (it.w && it.h ? it.w / it.h : 1.2);

export function Gallery() {
  const [roots, setRoots] = useState<RootInfo[]>([]);
  const [root, setRoot] = useState("");
  const [dir, setDir] = useState("");
  const [flat, setFlat] = useState(false);
  const [rand, setRand] = useState(false);
  const [randSeq, setRandSeq] = useState(0);
  const [sort, setSort] = useState("time");
  const [view, setView] = useState<View>("masonry");
  const [items, setItems] = useState<ImageItem[]>([]);
  const [dirs, setDirs] = useState<DirInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lb, setLb] = useState<LbOpen | null>(null);
  const [stageW, setStageW] = useState(0);
  const reqSeq = useRef(0);
  const loadingRef = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cols = useCols();

  useEffect(() => {
    api.roots().then((d) => {
      setRoots(d.roots);
      setRoot((cur) => cur || d.roots[0]?.id || "");
    }).catch((e) => toast.error(String(e.message ?? e)));
  }, []);

  // 视图偏好只在客户端读取，初值与 SSR 保持一致避免水合失败
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === "masonry" || v === "grid" || v === "justified") setView(v);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const pickView = (v: View) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };

  const load = useCallback(
    async (append: boolean) => {
      if (!root) return;
      // 滚动兜底会高频触发，续载期间直接忽略，避免重复同一 offset 请求
      if (append && (rand || loadingRef.current)) return;
      const seq = ++reqSeq.current;
      loadingRef.current = true;
      setLoading(true);
      try {
        const offset = append ? items.length : 0;
        const limit = append ? PAGE : Math.max(PAGE, items.length);
        // 随机一屏：整根目录洗牌取样，列数×约两屏行数，避免刚好铺满视口显得稀疏，上下限防止太少/太重
        const d = await api.images(
          rand
            ? { root, random: true, recursive: true, limit: Math.min(150, Math.max(36, cols * Math.ceil(window.innerHeight / 260) * 2)) }
            : { root, dir, recursive: flat, sort, offset, limit }
        );
        if (seq !== reqSeq.current) return; // 目录切换后丢弃过期响应
        setItems((prev) => (append ? [...prev, ...d.items] : d.items));
        setDirs(d.dirs);
        setTotal(d.total);
      } catch (e) {
        if (seq === reqSeq.current) toast.error(String((e as Error).message ?? e));
      } finally {
        if (seq === reqSeq.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [root, dir, flat, sort, rand, cols, items.length]
  );

  /* 目录/排序切换时清空并重新拉取，同步清空是预期行为 */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setItems([]);
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, dir, flat, sort, rand, randSeq]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // 页签重新可见时静默刷新，新丢进目录的图片无需手动刷新即可出现
  useEffect(() => {
    const onVis = () => {
      // 随机模式下不静默刷新：会打断当前这一屏的浏览
      if (document.visibilityState === "visible" && !rand) void load(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load, rand]);

  // 滚动到底自动续载，取代手动“加载更多”
  // 后台页签不产帧时 IntersectionObserver 不回调，故叠加 scroll 事件兜底
  useEffect(() => {
    const el = sentinel.current;
    if (!el || items.length >= total || rand) return;
    const io = new IntersectionObserver((es) => es[0]?.isIntersecting && void load(true), { rootMargin: "600px" });
    io.observe(el);
    const onScroll = () => {
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 800) void load(true);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [load, items.length, total, rand]);

  // 两端对齐排版需要容器实时宽度
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((es) => setStageW(es[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const openLb = (i: number, origin: HTMLImageElement | null) => setLb({ index: i, origin });

  // 切换时把飞回锚点更新为目标图的缩略图；未挂载（懒加载）则沿用旧锚点
  const navLb = (i: number) =>
    setLb((cur) => {
      if (!cur) return cur;
      const it = items[i];
      const el = it
        ? document.querySelector<HTMLImageElement>(`img[data-pp-key="${CSS.escape(`${it.rootId}:${it.rel}`)}"]`)
        : null;
      return { index: i, origin: el ?? cur.origin };
    });

  // 轮询分列：第 i 张放第 i%cols 列，列内自上而下，整体保持从左到右阅读顺序
  const colItems = (ci: number) =>
    items.map((it, i) => ({ it, i })).filter(({ i }) => i % cols === ci);

  // 两端对齐：按目标行高贪心切行，行宽精确铺满容器（Google Photos 式）
  const jRows = useMemo(() => {
    if (view !== "justified" || !stageW) return [];
    const target = stageW < 640 ? 150 : stageW < 1280 ? 210 : 260;
    const rows: { i: number; it: ImageItem; ar: number }[][] = [];
    let cur: { i: number; it: ImageItem; ar: number }[] = [];
    let arSum = 0;
    items.forEach((it, i) => {
      const ar = arOf(it);
      cur.push({ i, it, ar });
      arSum += ar;
      if ((stageW - GAP * (cur.length - 1)) / arSum <= target) {
        rows.push(cur);
        cur = [];
        arSum = 0;
      }
    });
    if (cur.length) rows.push(cur);
    return rows;
  }, [view, stageW, items]);

  const crumbs = dir ? dir.split("/") : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 px-3 sm:px-5 lg:px-8 pt-3 sm:pt-4 pointer-events-none">
        <div className="glass-bar mx-auto max-w-[1800px] pointer-events-auto">
          <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent dark:via-white/20" />
          <div className="px-3 sm:px-4 py-2 sm:py-2.5 flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <h1 className="order-1 font-display text-lg sm:text-xl font-bold tracking-wide flex items-center gap-2 sm:gap-2.5 text-foreground">
              <span className="grid size-8 sm:size-9 place-items-center rounded-xl bg-gradient-to-br from-primary/30 to-primary/10 text-primary shadow-inner"><Images size={18} /></span>
              拾光影廊
            </h1>
            {roots.length > 1 && (
              <GlassSelect
                items={roots.map((r) => ({ value: r.id, label: r.label }))}
                value={root}
                onChange={(v) => { setRoot(v); setDir(""); }}
                className="order-2 w-28 sm:w-32 shrink-0"
                placeholder="图库"
              />
            )}
            {/* 手机端两行布局：第一行 标题+根+主题/管理，第二行 视图/平铺/排序，面包屑占第三行（根目录时隐藏）；桌面端靠 order 还原为单行 */}
            <div className="order-3 sm:order-5 ml-auto flex items-center gap-2">
              <ThemeToggle />
              <Button variant="outline" size="lg" className={`${pill} px-2.5 sm:px-4`} render={<Link href="/admin" />} nativeButton={false}>
                <Settings2 size={15} className="sm:mr-1.5" /> <span className="hidden sm:inline">管理</span>
              </Button>
            </div>
            <div className="order-4 sm:order-4 basis-full sm:basis-auto sm:ml-auto flex items-center gap-2">
              <div className={`${pill} flex items-center gap-0.5 p-1`} role="group" aria-label="展示模式">
                {VIEWS.map((v) => (
                  <button
                    key={v.value}
                    title={v.label}
                    aria-pressed={view === v.value}
                    onClick={() => pickView(v.value)}
                    className={`grid size-8 place-items-center rounded-full transition-colors ${view === v.value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {v.icon}
                  </button>
                ))}
              </div>
              {!rand && (
                <button
                  title="平铺整个根目录"
                  aria-pressed={flat}
                  onClick={() => setFlat((v) => !v)}
                  className={`${pill} grid size-10 place-items-center ${flat ? "border-primary/40 bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <Layers size={16} />
                </button>
              )}
              <button
                title="随机一屏"
                aria-pressed={rand}
                onClick={() => setRand((v) => !v)}
                className={`${pill} grid size-10 place-items-center ${rand ? "border-primary/40 bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                <Shuffle size={16} />
              </button>
              {rand && (
                <button
                  title="换一批"
                  onClick={() => setRandSeq((s) => s + 1)}
                  className={`${pill} grid size-10 place-items-center text-muted-foreground hover:text-foreground`}
                >
                  <RefreshCw size={16} />
                </button>
              )}
              {/* 随机模式不吃排序，隐藏避免出现“改了没反应”的假象，退出后恢复原选择 */}
              {!rand && (
                <GlassSelect
                  items={SORTS}
                  value={sort}
                  onChange={setSort}
                  className="w-27"
                  align="end"
                  placeholder="排序"
                />
              )}
            </div>
            {/* 随机取样范围是整个根目录，此时面包屑不可点达，随目录分片一起隐藏 */}
            {!rand && (
              <nav className={`order-5 sm:order-3 basis-full sm:basis-auto flex items-center gap-1 text-sm text-muted-foreground min-w-0 overflow-hidden ${dir ? "" : "max-sm:hidden"}`}>
                <button className="hover:text-primary transition-colors shrink-0" onClick={() => setDir("")}>根目录</button>
                {crumbs.map((c, i) => (
                  <span key={i} className="flex items-center gap-1 shrink-0">
                    <span className="opacity-50">/</span>
                    <button
                      className="hover:text-primary transition-colors"
                      onClick={() => setDir(crumbs.slice(0, i + 1).join("/"))}
                    >
                      {c}
                    </button>
                  </span>
                ))}
              </nav>
            )}
          </div>
        </div>
      </header>

      <main ref={stageRef} className="mx-auto max-w-[1800px] px-3 sm:px-5 lg:px-8 py-4 sm:py-6">
        {!flat && !rand && dirs.length > 0 && (
          <div className="flex gap-2.5 flex-wrap mb-5">
            {dirs.map((d, i) => (
              <button
                key={d.name}
                className="anim-fade-up flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-4 py-2.5 text-sm hover:border-primary/60 hover:bg-primary/5 transition-colors"
                style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }}
                onClick={() => setDir(dir ? `${dir}/${d.name}` : d.name)}
              >
                <Folder size={17} className="text-primary" />
                {d.name}
                <Badge variant="secondary" className="text-[10px] rounded-full">{d.count}</Badge>
              </button>
            ))}
          </div>
        )}

        <div className="text-xs text-muted-foreground mb-3 font-medium tracking-wide">
          {rand ? (
            <>随机一屏 · {items.length} 张{loading ? " · 洗牌中…" : ""}</>
          ) : (
            <>共 {total} 张 · 已显示 {items.length}{loading ? " · 加载中…" : ""}</>
          )}
        </div>

        {/* CSS columns 是先填满第一列，顺序会竖着乱掉；改为 JS 轮询分列，保持从左到右的阅读顺序 */}
        <div>
          {items.length === 0 && loading && view === "masonry" && (
            <div className="flex items-start gap-2.5">
              {Array.from({ length: cols }).map((_, ci) => (
                <div key={ci} className="flex-1 min-w-0 flex flex-col gap-2.5">
                  {Array.from({ length: 4 }).map((__, ri) => {
                    const i = ci + ri * cols;
                    return (
                      <div key={ri} className="relative rounded-2xl bg-card overflow-hidden" style={{ height: skelH(i) }}>
                        <div className="absolute inset-0 skeleton-shimmer" />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          {items.length === 0 && loading && view !== "masonry" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="relative aspect-square rounded-2xl bg-card overflow-hidden">
                  <div className="absolute inset-0 skeleton-shimmer" />
                </div>
              ))}
            </div>
          )}

          {view === "masonry" && items.length > 0 && (
            <div className="flex items-start gap-2.5 sm:gap-3.5">
              {Array.from({ length: cols }).map((_, ci) => (
                <div key={ci} className="flex-1 min-w-0 flex flex-col gap-2.5 sm:gap-3.5">
                  {colItems(ci).map(({ it, i }) => (
                    <ThumbCard
                      key={`${it.rootId}:${it.rel}`}
                      item={it}
                      index={i}
                      cols={cols}
                      onOpen={(el) => openLb(i, el)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}

          {view === "grid" && items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5 sm:gap-3.5">
              {items.map((it, i) => (
                <ThumbCard
                  key={`${it.rootId}:${it.rel}`}
                  item={it}
                  index={i}
                  cols={6}
                  cell="square"
                  onOpen={(el) => openLb(i, el)}
                />
              ))}
            </div>
          )}

          {view === "justified" && jRows.length > 0 && (
            <div className="flex flex-col" style={{ gap: GAP }}>
              {jRows.map((row, ri) => {
                const arSum = row.reduce((s, c) => s + c.ar, 0);
                const rh = Math.min(stageW < 640 ? 150 : stageW < 1280 ? 210 : 260, (stageW - GAP * (row.length - 1)) / arSum);
                return (
                  <div key={ri} className="flex" style={{ gap: GAP }}>
                    {row.map(({ it, i, ar }) => (
                      <ThumbCard
                        key={`${it.rootId}:${it.rel}`}
                        item={it}
                        index={i}
                        cols={1}
                        cell={{ w: Math.round(ar * rh), h: Math.round(rh) }}
                        onOpen={(el) => openLb(i, el)}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {items.length === 0 && !loading && (
          <div className="py-28 text-center text-muted-foreground">
            <Images size={40} className="mx-auto mb-4 opacity-40" />
            当前目录没有图片。往图片目录丢文件，刷新这里就能看到。
          </div>
        )}
        {items.length > 0 && items.length < total && <div ref={sentinel} className="h-24" />}
        {loading && items.length > 0 && (
          <div className="py-6 text-center text-sm text-muted-foreground">加载中…</div>
        )}
      </main>

      {lb && <Lightbox items={items} open={lb} onClose={() => setLb(null)} onNav={navLb} />}
    </div>
  );
}

/** 骨架占位高度，按索引散列取模，图片到达后由真实高度接管 */
function skelH(i: number) {
  return 150 + ((i * 47) % 5) * 65;
}

// 断点与 Tailwind sm/md/lg/xl/2xl 对齐
function useCols() {
  const [cols, setCols] = useState(4);
  useEffect(() => {
    const calc = () => {
      const w = window.innerWidth;
      setCols(w < 640 ? 2 : w < 1024 ? 3 : w < 1280 ? 4 : w < 1536 ? 5 : 6);
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);
  return cols;
}

function ThumbCard({ item, index, cols, cell, onOpen }: {
  item: ImageItem;
  index: number;
  cols: number;
  /** undefined=瀑布流自然高度；"square"=方格裁切；对象=两端对齐的固定像素盒 */
  cell?: "square" | { w: number; h: number };
  onOpen: (origin: HTMLImageElement | null) => void;
}) {
  const box = useRef<HTMLButtonElement>(null);
  const [show, setShow] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // 接近视口才挂 <img>，比 loading="lazy" 的浏览器启发式更可控
  useEffect(() => {
    const el = box.current;
    if (!el || show) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver((es) => {
      if (!es[0]?.isIntersecting) return;
      io.disconnect();
      // DOM 是列序，浏览器同域并发队列会按列取图；按行号错开挂载，让整行跨列一起进场
      t = setTimeout(() => setShow(true), (Math.floor(index / cols) % 6) * 55);
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(t); };
  }, [show, index, cols]);

  const fixed = typeof cell === "object" ? cell : null;
  const style = fixed
    ? { width: fixed.w, height: fixed.h }
    : cell === "square"
      ? undefined
      : loaded ? undefined : { height: skelH(index) };

  return (
    <div className="anim-card-in" style={{ animationDelay: `${(index % 8) * 45}ms` }}>
      <button
        ref={box}
        className={`thumb-shine relative overflow-hidden rounded-2xl bg-card card-lift group text-left active:scale-[0.98] ${cell === "square" ? "w-full aspect-square" : ""}`}
        style={style}
        onClick={() => onOpen(box.current?.querySelector("img") ?? null)}
      >
        {show && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.thumb}
            alt={item.name}
            data-pp-key={`${item.rootId}:${item.rel}`}
            data-loaded={loaded ? "true" : "false"}
            onLoad={() => setLoaded(true)}
            className={cell
              ? "absolute inset-0 w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-500"
              : "img-reveal w-full h-auto object-cover group-hover:scale-[1.03] transition-transform duration-500"}
          />
        )}
        {!loaded && <div className="absolute inset-0 skeleton-shimmer" />}
        <div className="absolute inset-x-0 bottom-0 z-[2] px-3 py-2 bg-gradient-to-t from-black/75 via-black/25 to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-300 text-xs text-white/90 truncate">
          {item.name}
        </div>
      </button>
    </div>
  );
}
