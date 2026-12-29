"use client";

import { useState } from "react";
import { api, encodeRel, fmtBytes, type DupGroup, type RootInfo } from "../api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Copy, Loader2 } from "lucide-react";

export function DuplicatesTab({ roots }: { roots: RootInfo[] }) {
  const [groups, setGroups] = useState<DupGroup[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());

  const key = (g: string) => g;
  const writable = (rootId: string) => roots.find((r) => r.id === rootId)?.writable;

  const scan = async () => {
    setBusy(true);
    try {
      const d = await api.duplicates();
      setGroups(d.groups);
      setSel(new Set());
      if (!d.groups.length) toast("未发现重复图片");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeDup = async () => {
    const rels = [...sel].map((k) => JSON.parse(k) as { rootId: string; rel: string });
    const byRoot = new Map<string, string[]>();
    for (const r of rels) {
      if (!writable(r.rootId)) continue; // 只读目录仅在报告中列出，不动文件
      byRoot.set(r.rootId, [...(byRoot.get(r.rootId) ?? []), r.rel]);
    }
    try {
      for (const [root, list] of byRoot) await api.del(root, list);
      toast.success(`${rels.length} 张重复图已移入回收站`);
      setGroups(null);
      setSel(new Set());
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button onClick={() => void scan()} disabled={busy}>
          {busy ? <Loader2 size={14} className="mr-1 animate-spin" /> : <Copy size={14} className="mr-1" />}
          {busy ? "扫描中（大目录需要一些时间）…" : "扫描重复图片"}
        </Button>
        {groups && <span className="text-sm text-muted-foreground">{groups.length} 组重复</span>}
        {sel.size > 0 && (
          <Button variant="destructive" size="sm" className="ml-auto" onClick={() => void removeDup()}>
            将所选 {sel.size} 张移入回收站
          </Button>
        )}
      </div>
      {groups?.map((g, gi) => (
        <div key={gi} className="rounded-lg border border-border bg-card p-3">
          <div className="text-xs text-muted-foreground mb-2">组 {gi + 1} · 单张 {fmtBytes(g.size)} · 可回收 {fmtBytes(g.size * (g.files.length - 1))}</div>
          <div className="flex gap-2 flex-wrap">
            {g.files.map((f, fi) => {
              const k = key(JSON.stringify(f));
              const ro = !writable(f.rootId);
              return (
                <label
                  key={fi}
                  className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs cursor-pointer ${sel.has(k) ? "border-primary bg-primary/10" : "border-border"} ${ro ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <Checkbox
                    checked={sel.has(k)}
                    disabled={ro || fi === 0}
                    onCheckedChange={() => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/thumb/${f.rootId}/${encodeRel(f.rel)}`} alt="" className="w-10 h-10 object-cover rounded" loading="lazy" />
                  <span className="max-w-56 truncate" title={`${f.rootId}/${f.rel}`}>{f.rootId}/{f.rel}</span>
                  {ro && <Badge variant="outline" className="text-[10px]">只读</Badge>}
                  {fi === 0 && <Badge variant="secondary" className="text-[10px]">建议保留</Badge>}
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
