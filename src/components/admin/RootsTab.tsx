"use client";

import { useEffect, useState } from "react";
import { api, type AdminRootInfo, type BrowseResult } from "../api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowUp, Folder, HardDrive, Plus, FolderSearch, X } from "lucide-react";

export function RootsTab() {
  const [roots, setRoots] = useState<AdminRootInfo[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [browse, setBrowse] = useState<BrowseResult | null>(null);

  const load = () => api.adminRoots().then((d) => setRoots(d.roots)).catch((e) => toast.error((e as Error).message));
  useEffect(() => { void load(); }, []);

  const add = async (p: string) => {
    const t = p.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      await api.addRoot(t);
      setInput("");
      await load();
      toast.success("已添加为图库根目录");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: AdminRootInfo) => {
    try {
      await api.removeRoot(r.id);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const openPicker = () => {
    setPickerOpen(true);
    void api.browse(input.trim() || undefined).then(setBrowse).catch((e) => toast.error((e as Error).message));
  };
  const go = (p: string) => void api.browse(p).then(setBrowse).catch((e) => toast.error((e as Error).message));

  return (
    <div className="max-w-3xl space-y-4">
      <div className="text-sm text-muted-foreground space-y-1">
        <p>画廊显示根目录：把服务所在机器上的任意图片文件夹添加为只读图库；移除只解除关联，不会删除磁盘文件。</p>
        <p className="text-xs">路径以运行本服务的文件系统为准（部署在服务器时即服务器目录），进程需有读取权限；改动后刷新画廊首页生效。</p>
      </div>
      <form className="flex gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); void add(input); }}>
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="/path/to/图片 或 ~/Downloads/xxx"
          spellCheck={false}
          autoComplete="off"
          className="font-mono"
        />
        <Button type="button" variant="outline" onClick={openPicker}>
          <FolderSearch size={14} className="mr-1" /> 浏览
        </Button>
        <Button type="submit" disabled={busy || !input.trim()}>
          <Plus size={14} className="mr-1" /> 添加
        </Button>
      </form>
      <div className="space-y-2">
        {roots.map((r) => (
          <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3">
            {r.id === "up" ? (
              <HardDrive size={17} className="shrink-0 text-primary" />
            ) : (
              <Folder size={17} className={`shrink-0 ${r.missing ? "text-destructive" : "text-primary"}`} />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium">
                {r.label}
                {r.id === "up" && <Badge variant="secondary" className="text-[10px] rounded-full">上传目录 · 固定</Badge>}
                {r.missing && <Badge variant="destructive" className="text-[10px] rounded-full">目录不存在</Badge>}
              </div>
              <div className="truncate font-mono text-xs text-muted-foreground">{r.base}</div>
            </div>
            {r.id !== "up" && (
              <Button size="sm" variant="outline" className="ml-auto shrink-0" onClick={() => void remove(r)}>
                <X size={13} className="mr-1" /> 移除
              </Button>
            )}
          </div>
        ))}
      </div>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>选择目录</DialogTitle></DialogHeader>
          <div className="truncate rounded-lg bg-muted/60 px-3 py-2 font-mono text-xs">{browse?.path ?? "读取中…"}</div>
          <div className="max-h-80 overflow-auto rounded-lg border border-border/60 p-1">
            {browse && (
              <>
                {browse.parent && (
                  <button
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-muted-foreground hover:bg-primary/10 hover:text-primary"
                    onClick={() => go(browse.parent!)}
                  >
                    <ArrowUp size={14} className="shrink-0" /> 上级目录
                  </button>
                )}
                {browse.dirs.map((d) => (
                  <button
                    key={d.path}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-primary/10 hover:text-primary"
                    onClick={() => go(d.path)}
                  >
                    <Folder size={14} className="shrink-0 text-primary" />
                    <span className="truncate">{d.name}</span>
                  </button>
                ))}
                {browse.dirs.length === 0 && (
                  <div className="py-10 text-center text-sm text-muted-foreground">没有子目录，可直接添加当前目录</div>
                )}
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickerOpen(false)}>取消</Button>
            <Button disabled={!browse || busy} onClick={() => { const p = browse?.path; setPickerOpen(false); if (p) void add(p); }}>
              添加此目录
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
