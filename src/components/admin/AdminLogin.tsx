"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "../api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Home, Lock } from "lucide-react";

export function AdminLogin() {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.login(pw);
      location.reload();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <Card className="w-full max-w-sm rounded-3xl anim-fade-up">
        <CardHeader>
          <CardTitle className="font-display text-xl flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-primary"><Lock size={18} /></span> 管理登录</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            type="password"
            placeholder="管理口令（.env.local 中的 ADMIN_PASSWORD）"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void submit()}
            autoFocus
          />
          <Button className="w-full h-11 rounded-xl text-base" onClick={() => void submit()} disabled={busy || !pw}>
            {busy ? "验证中…" : "登录"}
          </Button>
          <Button variant="ghost" className="w-full" render={<Link href="/" />} nativeButton={false}>
            <Home size={15} className="mr-1.5" /> 返回画廊
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
