"use client";

import { useEffect, useState } from "react";
import { api, type AdminRootInfo, type CheckDirResult } from "../api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Folder, FolderCheck, HardDrive, Plus, X } from "lucide-react";

export function RootsTab() {
  const [roots, setRoots] = useState<AdminRootInfo[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<CheckDirResult | null>(null);

  const load = () => api.adminRoots().then((d) => setRoots(d.roots)).catch((e) => toast.error((e as Error).message));
  useEffect(() => { void load(); }, []);

  const add = async (p: string) => {
    const t = p.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      await api.addRoot(t);
      setInput("");
      setCheck(null);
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

  // 服务端只回数量不回目录名：粘贴路径后先确认选对了目录再添加
  const verify = async () => {
    const t = input.trim();
    if (!t || checking) return;
    setChecking(true);
    try {
      setCheck(await api.checkDir(t));
    } catch (e) {
      setCheck(null);
      toast.error((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <div className="text-sm text-muted-foreground space-y-1">
        <p>画廊显示根目录：把服务所在机器上的图片文件夹添加为只读图库；移除只解除关联，不会删除磁盘文件。</p>
        <p className="text-xs">路径以运行本服务的文件系统为准（部署在服务器时即服务器目录），进程需有读取权限；改动后刷新画廊首页生效。</p>
      </div>
      <form className="flex gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); void add(input); }}>
        <Input
          value={input}
          onChange={(e) => { setInput(e.target.value); setCheck(null); }}
          placeholder="/srv/.../pictures 或 ~/Downloads/xxx"
          spellCheck={false}
          autoComplete="off"
          className="font-mono"
        />
        <Button type="button" variant="outline" disabled={busy || !input.trim()} onClick={() => void verify()}>
          <FolderCheck size={14} className="mr-1" /> 验证
        </Button>
        <Button type="submit" disabled={busy || !input.trim()}>
          <Plus size={14} className="mr-1" /> 添加
        </Button>
      </form>
      {check && (
        <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="rounded-full">{check.images} 张图片</Badge>
          <Badge variant="secondary" className="rounded-full">{check.subdirs} 个子目录</Badge>
          <span className="truncate font-mono text-muted-foreground">{check.path}</span>
        </div>
      )}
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
    </div>
  );
}
