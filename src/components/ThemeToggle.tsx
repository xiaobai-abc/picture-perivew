"use client";

import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { applyTheme, storedTheme, type Theme } from "@/lib/theme";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ITEMS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "light", label: "浅色", icon: <Sun size={15} /> },
  { value: "dark", label: "暗色", icon: <Moon size={15} /> },
  { value: "system", label: "跟随系统", icon: <Monitor size={15} /> },
];

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => storedTheme());

  const pick = (t: Theme) => {
    localStorage.setItem("pp-theme", t);
    setTheme(t);
    applyTheme(t);
  };

  const Cur = ITEMS.find((i) => i.value === theme)!.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="lg" className="size-11 rounded-full p-0" aria-label="切换主题" />}
      >
        <span className="grid place-items-center transition-transform duration-300 hover:rotate-45">{Cur}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ITEMS.map((i) => (
          <DropdownMenuItem key={i.value} onClick={() => pick(i.value)} className="gap-2">
            {i.icon} {i.label}
            {theme === i.value && <span className="ml-auto text-primary">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
