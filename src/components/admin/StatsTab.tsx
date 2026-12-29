"use client";

import { useEffect, useState } from "react";
import { api, fmtBytes, type Stats } from "../api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export function StatsTab() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { api.stats().then(setS).catch((e) => toast.error((e as Error).message)); }, []);
  if (!s) return <div className="text-sm text-muted-foreground">统计中…</div>;
  const imgBytes = s.roots.reduce((a, r) => a + r.bytes, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground font-normal">图片总量</CardTitle></CardHeader>
          <CardContent className="text-xl">{s.roots.reduce((a, r) => a + r.count, 0)} 张</CardContent></Card>
        <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground font-normal">原图占用</CardTitle></CardHeader>
          <CardContent className="text-xl">{fmtBytes(imgBytes)}</CardContent></Card>
        <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground font-normal">缩略图缓存</CardTitle></CardHeader>
          <CardContent className="text-xl">{fmtBytes(s.cacheBytes)} <span className="text-xs text-muted-foreground">/ 400MB</span></CardContent></Card>
        <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground font-normal">回收站</CardTitle></CardHeader>
          <CardContent className="text-xl">{fmtBytes(s.trashBytes)} <span className="text-xs text-muted-foreground">/{s.trashCount} 项</span></CardContent></Card>
      </div>
      <div className="space-y-2">
        {s.roots.map((r) => (
          <div key={r.id} className="flex items-center gap-3 text-sm border-b border-border pb-2">
            <span className="w-48 truncate">{r.label}</span>
            <Badge variant={r.writable ? "default" : "secondary"}>{r.writable ? "可写" : "只读"}</Badge>
            <span className="text-muted-foreground">{r.count} 张 · {fmtBytes(r.bytes)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
