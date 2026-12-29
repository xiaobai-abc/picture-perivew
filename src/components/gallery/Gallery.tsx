"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Folder, Images, Settings2, LayoutGrid, Layers } from "lucide-react";
import { api, type DirInfo, type ImageItem, type RootInfo } from "../api";
import { Lightbox, type LbOpen } from "./Lightbox";
import { ThemeToggle } from "../ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const PAGE = 90;

export function Gallery() {
  const [roots, setRoots] = useState<RootInfo[]>([]);
  const [root, setRoot] = useState("");
  const [dir, setDir] = useState("");
  const [flat, setFlat] = useState(false);
  const [sort, setSort] = useState("time");
  const [items, setItems] = useState<ImageItem[]>([]);
  const [dirs, setDirs] = useState<DirInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lb, setLb] = useState<LbOpen | null>(null);
  const reqSeq = useRef(0);
  const loadingRef = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.roots().then((d) => {
      setRoots(d.roots);
      setRoot((cur) => cur || d.roots[0]?.id || "");
    }).catch((e) => toast.error(String(e.message ?? e)));
  }, []);

  const load = useCallback(
    async (append: boolean) => {
      if (!root) return;
      // 滚动兜底会高频触发，续载期间直接忽略，避免重复同一 offset 请求
      if (append && loadingRef.current) return;
      const seq = ++reqSeq.current;
      loadingRef.current = true;
      setLoading(true);
      try {
        const offset = append ? items.length : 0;
        const limit = append ? PAGE : Math.max(PAGE, items.length);
        const d = await api.images({ root, dir, recursive: flat, sort, offset, limit });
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
    [root, dir, flat, sort, items.length]
  );

  /* 目录/排序切换时清空并重新拉取，同步清空是预期行为 */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setItems([]);
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, dir, flat, sort]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // 页签重新可见时静默刷新，新丢进目录的图片无需手动刷新即可出现
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);

  // 滚动到底自动续载，取代手动“加载更多”
  // 后台页签不产帧时 IntersectionObserver 不回调，故叠加 scroll 事件兜底
  useEffect(() => {
    const el = sentinel.current;
    if (!el || items.length >= total) return;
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
  }, [load, items.length, total]);

  const openLb = (i: number, from: HTMLElement | null) => {
    const img = from?.querySelector("img") ?? null;
    setLb({ index: i, rect: img?.getBoundingClientRect() });
  };

  const crumbs = dir ? dir.split("/") : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 px-3 sm:px-5 lg:px-8 pt-3 sm:pt-4 pointer-events-none">
        <div className="mx-auto max-w-[1800px] pointer-events-auto rounded-2xl border border-border/60 bg-card/70 backdrop-blur-xl shadow-lg shadow-black/10">
          <div className="px-4 sm:px-5 py-3 flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wide flex items-center gap-2.5 text-foreground">
              <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-primary"><Images size={19} /></span>
              拾光影廊
            </h1>
            {roots.length > 1 && (
              <Select value={root} onValueChange={(v) => { setRoot(String(v)); setDir(""); }}>
                <SelectTrigger className="w-36 h-10" size="sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roots.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <nav className="flex items-center gap-1 text-sm text-muted-foreground min-w-0 overflow-hidden">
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
            <div className="ml-auto flex items-center gap-2">
              <Button
                variant={flat ? "default" : "outline"}
                size="lg"
                className="rounded-full px-4"
                onClick={() => setFlat((v) => !v)}
                title="把当前根目录所有图片平铺展示"
              >
                {flat ? <Layers size={15} className="mr-1.5" /> : <LayoutGrid size={15} className="mr-1.5" />}
                {flat ? "平铺中" : "平铺"}
              </Button>
              <Select value={sort} onValueChange={(v) => setSort(String(v))}>
                <SelectTrigger className="w-32 h-11" size="sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="time">最新优先</SelectItem>
                  <SelectItem value="oldest">最早优先</SelectItem>
                  <SelectItem value="name">按名称</SelectItem>
                  <SelectItem value="size">按大小</SelectItem>
                </SelectContent>
              </Select>
              <ThemeToggle />
              <Button variant="outline" size="lg" className="rounded-full px-4" render={<Link href="/admin" />}>
                <Settings2 size={15} className="mr-1.5" /> <span className="hidden sm:inline">管理</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1800px] px-3 sm:px-5 lg:px-8 py-4 sm:py-6">
        {!flat && dirs.length > 0 && (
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
          共 {total} 张 · 已显示 {items.length}{loading ? " · 加载中…" : ""}
        </div>

        <div className="columns-2 md:columns-3 lg:columns-4 xl:columns-5 2xl:columns-6 gap-2.5 sm:gap-3.5">
          {items.map((it, i) => (
            <button
              key={`${it.rootId}:${it.rel}`}
              className="mb-2.5 sm:mb-3.5 break-inside-avoid w-full overflow-hidden rounded-2xl bg-card card-lift group relative text-left"
              onClick={(e) => openLb(i, e.currentTarget)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={it.thumb}
                alt={it.name}
                loading="lazy"
                data-loaded="false"
                onLoad={(e) => { e.currentTarget.dataset.loaded = "true"; }}
                className="img-reveal w-full h-auto object-cover group-hover:scale-[1.03] transition-transform duration-500"
              />
              <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/75 via-black/25 to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-300 text-xs text-white/90 truncate">
                {it.name}
              </div>
            </button>
          ))}
          {loading && items.length === 0 && Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="relative mb-3.5 break-inside-avoid rounded-2xl bg-card overflow-hidden" style={{ height: 140 + (i % 4) * 70 }}>
              <div className="absolute inset-0 skeleton-shimmer" />
            </div>
          ))}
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

      {lb && <Lightbox items={items} open={lb} onClose={() => setLb(null)} onNav={(i, from) => setLb({ index: i, rect: from?.getBoundingClientRect() })} />}
    </div>
  );
}
