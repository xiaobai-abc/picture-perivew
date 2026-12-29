"use client";

import { useEffect, useState } from "react";
import { api, fmtBytes, fmtDate, type TrashItem } from "../api";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { RotateCcw, Trash2, Eraser } from "lucide-react";

export function TrashTab() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const load = () => api.trashList().then((d) => setItems(d.items)).catch((e) => toast.error((e as Error).message));
  useEffect(() => { void load(); }, []);

  const act = async (action: "restore" | "purge" | "empty", ids?: string[]) => {
    try {
      await api.trashAction(action, ids);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span>{items.length} 项 · 占用 {fmtBytes(items.reduce((s, x) => s + x.size, 0))}</span>
        <span className="text-xs">超过 7 天或总量超 1GB 会自动彻底清理</span>
        {items.length > 0 && (
          <Button size="sm" variant="destructive" className="ml-auto" onClick={() => void act("empty")}>
            <Eraser size={13} className="mr-1" /> 清空回收站
          </Button>
        )}
      </div>
      {items.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground text-sm">回收站是空的</div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>文件</TableHead><TableHead>原路径</TableHead><TableHead>大小</TableHead>
              <TableHead>删除时间</TableHead><TableHead className="w-40" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="max-w-48 truncate">{t.name}</TableCell>
                <TableCell className="text-xs font-mono text-muted-foreground max-w-64 truncate">{t.orig}</TableCell>
                <TableCell>{fmtBytes(t.size)}</TableCell>
                <TableCell className="text-xs">{fmtDate(t.deletedAt)}</TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button size="sm" variant="outline" onClick={() => void act("restore", [t.id])}>
                    <RotateCcw size={13} className="mr-1" /> 还原
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => void act("purge", [t.id])}>
                    <Trash2 size={13} className="mr-1" /> 清除
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
