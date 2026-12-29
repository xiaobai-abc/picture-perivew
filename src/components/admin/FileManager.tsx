"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api, fmtBytes,
  type DirInfo, type ImageItem, type OrganizePlan, type RootInfo,
} from "../api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger,
} from "@/components/ui/combobox";
import { Progress } from "@/components/ui/progress";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { UploadCloud, Pencil, FolderInput, Trash2, Wand2, Lock } from "lucide-react";

const PAGE = 200;

export function FileManager({ roots }: { roots: RootInfo[] }) {
  const [root, setRoot] = useState(roots.find((r) => r.writable)?.id ?? roots[0]?.id ?? "");
  const [dir, setDir] = useState("");
  const [items, setItems] = useState<ImageItem[]>([]);
  const [dirs, setDirs] = useState<DirInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [dialog, setDialog] = useState<null | "rename" | "move" | "organize">(null);
  const [plans, setPlans] = useState<OrganizePlan[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const reqSeq = useRef(0);

  const cur = roots.find((r) => r.id === root);
  const canWrite = Boolean(cur?.writable);

  const load = useCallback(async () => {
    const seq = ++reqSeq.current;
    setLoading(true);
    try {
      const d = await api.images({ root, dir, limit: PAGE });
      if (seq !== reqSeq.current) return;
      setItems(d.items);
      setDirs(d.dirs);
      setTotal(d.total);
      setSel(new Set());
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }, [root, dir]);

  // 依赖变化即重新拉取列表，load 内同步置 loading 属预期，非级联渲染
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const selRels = [...sel];

  const toggle = (rel: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(rel)) n.delete(rel); else n.add(rel);
      return n;
    });

  const doUpload = async (files: File[]) => {
    if (!files.length || !canWrite) return;
    setUploadPct(0);
    try {
      const r = await api.upload(root, dir, files, setUploadPct);
      toast.success(`已上传 ${r.saved.length} 张`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploadPct(null);
    }
  };

  const doDelete = async () => {
    try {
      await api.del(root, selRels);
      toast.success(`${selRels.length} 张已移入回收站`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const openOrganize = async () => {
    try {
      const r = await api.organize(root, selRels, true);
      setPlans(r.plans);
      setDialog("organize");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const runOrganize = async () => {
    try {
      const r = await api.organize(root, selRels, false);
      toast.success(`已归档 ${r.plans.length} 张`);
      setDialog(null);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const crumbs = dir ? dir.split("/") : [];
  const relsKey = (rel: string) => rel;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        {roots.length > 1 && (
          <div className="flex items-center gap-0.5 flex-wrap rounded-full border border-input/50 bg-input/15 p-1" role="group" aria-label="切换图库根目录">
            {roots.map((r) => (
              <button
                key={r.id}
                aria-pressed={root === r.id}
                onClick={() => { setRoot(r.id); setDir(""); }}
                className={`h-7 rounded-full px-3 text-sm whitespace-nowrap transition-colors ${root === r.id ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        {!canWrite && (
          <Badge variant="outline" className="gap-1 text-primary border-primary/40 bg-primary/5">
            <Lock size={12} /> 只读目录：展示可浏览，不可修改
          </Badge>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button size="lg" variant="outline" className="rounded-full px-4" onClick={() => fileInput.current?.click()} disabled={!canWrite || uploadPct !== null}>
            <UploadCloud size={14} className="mr-1" /> 上传
          </Button>
          <input
            ref={fileInput} type="file" multiple hidden
            accept="image/*"
            onChange={(e) => { void doUpload([...(e.target.files ?? [])]); e.target.value = ""; }}
          />
        </div>
      </div>

      <nav className="flex items-center gap-1 text-sm text-muted-foreground flex-wrap">
        <button className="hover:text-white" onClick={() => setDir("")}>根目录</button>
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            <span>/</span>
            <button className="hover:text-white" onClick={() => setDir(crumbs.slice(0, i + 1).join("/"))}>{c}</button>
          </span>
        ))}
        <span className="ml-2 text-xs text-muted-foreground">{items.length} / {total} 张</span>
      </nav>

      {dirs.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {dirs.map((d) => (
            <button
              key={d.name}
              className="text-sm rounded-md border border-border bg-card px-2.5 py-1.5 hover:border-primary/70 text-foreground"
              onClick={() => setDir(dir ? `${dir}/${d.name}` : d.name)}
            >
              📁 {d.name} <span className="text-muted-foreground">({d.count})</span>
            </button>
          ))}
        </div>
      )}

      {sel.size > 0 && canWrite && (
        <div className="sticky top-20 z-30 flex items-center gap-2 rounded-2xl border border-border/60 bg-card/90 backdrop-blur-xl px-4 py-2.5 shadow-lg anim-fade-up">
          <span className="text-sm">已选 {sel.size} 张</span>
          <Button size="lg" className="rounded-xl" variant="outline" onClick={() => setSel(new Set(items.map((i) => relsKey(i.rel))))}>全选本页</Button>
          <Button size="lg" className="rounded-xl" variant="outline" onClick={() => setSel(new Set())}>清除</Button>
          <div className="ml-auto flex gap-2">
            <Button size="lg" className="rounded-xl" variant="outline" disabled={sel.size !== 1} onClick={() => setDialog("rename")}>
              <Pencil size={13} className="mr-1" /> 重命名
            </Button>
            <Button size="lg" className="rounded-xl" variant="outline" onClick={() => setDialog("move")}>
              <FolderInput size={13} className="mr-1" /> 移动到
            </Button>
            <Button size="lg" className="rounded-xl" variant="outline" onClick={() => void openOrganize()}>
              <Wand2 size={13} className="mr-1" /> 规整归档
            </Button>
            <Button size="lg" variant="destructive" className="rounded-xl" onClick={() => void doDelete()}>
              <Trash2 size={13} className="mr-1" /> 移入回收站
            </Button>
          </div>
        </div>
      )}

      {uploadPct !== null && (
        <div className="flex items-center gap-2 text-sm">
          <Progress value={uploadPct} className="w-64" />
          <span>{uploadPct}%</span>
        </div>
      )}

      <div
        className={`grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2 rounded-xl p-2 transition-colors ${dragOver ? "outline outline-2 outline-dashed outline-primary bg-primary/10" : ""}`}
        onDragOver={(e) => { e.preventDefault(); if (canWrite) setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void doUpload([...e.dataTransfer.files]);
        }}
      >
        {items.map((it) => (
          <div
            key={relsKey(it.rel)}
            className={`relative rounded-lg overflow-hidden bg-card border ${sel.has(relsKey(it.rel)) ? "border-primary" : "border-transparent"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={it.thumb} alt={it.name} loading="lazy"
              className="w-full aspect-square object-cover cursor-pointer"
              onClick={() => toggle(relsKey(it.rel))}
            />
            {canWrite && (
              <Checkbox
                className="absolute top-1.5 left-1.5"
                checked={sel.has(relsKey(it.rel))}
                onCheckedChange={() => toggle(relsKey(it.rel))}
              />
            )}
            <div className="p-1.5">
              <div className="text-[11px] truncate" title={it.rel}>{it.name}</div>
              <div className="text-[10px] text-muted-foreground flex justify-between">
                <span>{fmtBytes(it.size)}</span>
                <span>{new Date(it.mtime).toLocaleDateString("zh-CN")}</span>
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && !loading && (
          <div className="col-span-full py-16 text-center text-muted-foreground text-sm">
            此目录暂无图片{canWrite ? "，可直接拖拽文件到此处上传" : ""}
          </div>
        )}
      </div>
      {total > items.length && (
        <Button variant="outline" size="lg" className="rounded-full px-5" onClick={async () => {
          const d = await api.images({ root, dir, offset: items.length, limit: PAGE });
          setItems((prev) => [...prev, ...d.items]);
        }}>加载更多</Button>
      )}

      <RenameDialog
        open={dialog === "rename"}
        initial={selRels[0]?.split("/").pop() ?? ""}
        onOpenChange={(o) => !o && setDialog(null)}
        onOk={async (name) => {
          try {
            await api.rename(root, selRels[0], name);
            toast.success("已重命名");
            setDialog(null);
            await load();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      />
      <MoveDialog
        open={dialog === "move"}
        root={root}
        onOpenChange={(o) => !o && setDialog(null)}
        onOk={async (destDir) => {
          try {
            await api.move(root, selRels, destDir);
            toast.success(`已移动 ${selRels.length} 张到 ${destDir || "根目录"}`);
            setDialog(null);
            await load();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      />
      <Dialog open={dialog === "organize"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>规整预览：按拍摄时间归档到 YYYY/MM</DialogTitle>
          </DialogHeader>
          <div className="max-h-80 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow><TableHead>原路径</TableHead><TableHead>新路径</TableHead><TableHead>时间来源</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((p, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-xs font-mono">{p.from}</TableCell>
                    <TableCell className="text-xs font-mono text-primary">{p.to}</TableCell>
                    <TableCell><Badge variant={p.dateSource === "exif" ? "default" : "secondary"}>{p.dateSource}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>取消</Button>
            <Button onClick={() => void runOrganize()}>确认归档 {plans.length} 张</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RenameDialog({ open, initial, onOpenChange, onOk }: {
  open: boolean; initial: string; onOpenChange: (o: boolean) => void; onOk: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  // 弹窗打开时同步输入框初值
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (open) setName(initial); }, [open, initial]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>重命名</DialogTitle></DialogHeader>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="新文件名（含扩展名）" autoFocus />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button disabled={!name} onClick={() => onOk(name)}>确定</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({ open, root, onOpenChange, onOk }: {
  open: boolean; root: string; onOpenChange: (o: boolean) => void; onOk: (destDir: string) => void;
}) {
  const [tree, setTree] = useState<string[]>([]);
  const [dest, setDest] = useState("");
  const [custom, setCustom] = useState("");
  useEffect(() => {
    if (open) api.tree(root).then((d) => setTree(d.dirs)).catch(() => setTree([]));
  }, [open, root]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>移动到目录</DialogTitle></DialogHeader>
        <Combobox items={[{ value: "", label: "根目录" }, ...tree.map((d) => ({ value: d, label: d }))]} itemToStringLabel={(v) => (v === "" ? "根目录" : String(v))} value={dest} onValueChange={(v) => setDest(String(v))}>
          <ComboboxTrigger className="w-full" />
          <ComboboxContent>
            <ComboboxInput placeholder="搜索现有目录" showTrigger={false} className="!w-full" />
            <ComboboxEmpty>无匹配目录</ComboboxEmpty>
            <ComboboxList>
              {(d: { value: string; label: string }) => (
                <ComboboxItem key={d.value} value={d.value}>{d.label}</ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="或输入新目录（如 2026/trip）" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button disabled={!dest && !custom} onClick={() => onOk(custom || dest)}>移动</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
