"use client";

import Link from "next/link";
import { api, type RootInfo } from "../api";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ThemeToggle } from "../ThemeToggle";
import { FolderCog, Home, LogOut } from "lucide-react";
import { FileManager } from "./FileManager";
import { DuplicatesTab } from "./DuplicatesTab";
import { RootsTab } from "./RootsTab";
import { TrashTab } from "./TrashTab";
import { StatsTab } from "./StatsTab";

export function AdminPanel({ roots }: { roots: RootInfo[] }) {
  const router = useRouter();
  const logout = async () => {
    await api.logout().catch(() => {});
    router.replace("/admin");
    router.refresh();
  };
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 px-3 sm:px-5 lg:px-8 pt-3 pointer-events-none">
        <div className="mx-auto max-w-[1600px] pointer-events-auto rounded-2xl border border-border/60 bg-card/70 backdrop-blur-xl shadow-lg shadow-black/10">
          <div className="px-4 sm:px-5 py-3 flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-xl font-bold tracking-wide flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-primary"><FolderCog size={19} /></span>
              图片管理
            </h1>
            <div className="ml-auto flex items-center gap-2.5">
              <ThemeToggle />
              <Button variant="outline" size="lg" className="rounded-full px-4" render={<Link href="/" />} nativeButton={false}>
                <Home size={15} className="mr-1.5" /> 画廊
              </Button>
              <Button variant="outline" size="lg" className="rounded-full px-4" onClick={() => void logout()}>
                <LogOut size={15} className="mr-1.5" /> 退出
              </Button>
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-3 sm:px-5 lg:px-8 py-4 sm:py-6">
        <Tabs defaultValue="files">
          <TabsList className="h-12">
            <TabsTrigger value="files" className="px-4 text-sm">文件管理</TabsTrigger>
            <TabsTrigger value="roots" className="px-4 text-sm">根目录</TabsTrigger>
            <TabsTrigger value="dup" className="px-4 text-sm">重复检测</TabsTrigger>
            <TabsTrigger value="trash" className="px-4 text-sm">回收站</TabsTrigger>
            <TabsTrigger value="stats" className="px-4 text-sm">存储统计</TabsTrigger>
          </TabsList>
          <TabsContent value="files" className="mt-4"><FileManager roots={roots} /></TabsContent>
          <TabsContent value="roots" className="mt-4"><RootsTab /></TabsContent>
          <TabsContent value="dup" className="mt-4"><DuplicatesTab roots={roots} /></TabsContent>
          <TabsContent value="trash" className="mt-4"><TrashTab /></TabsContent>
          <TabsContent value="stats" className="mt-4"><StatsTab /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
