"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { cn } from "cn";
import { Check, ChevronDown } from "lucide-react";

export interface GlassOption {
  value: string;
  label: string;
}

/**
 * 画廊专用的轻量下拉：胶囊触发器 + 玻璃弹层，跟随头部视觉。
 * 只做固定选项单选（无搜索），需要过滤场景再用 Combobox。
 */
export function GlassSelect({
  items,
  value,
  onChange,
  placeholder = "选择…",
  className,
  popupClassName,
  align = "start",
}: {
  items: GlassOption[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** 触发器宽度等布局类 */
  className?: string;
  popupClassName?: string;
  align?: "start" | "center" | "end";
}) {
  const cur = items.find((i) => i.value === value);
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => v != null && onChange(String(v))}>
      <SelectPrimitive.Trigger
        className={cn(
          "group/trigger flex h-10 w-fit min-w-0 items-center justify-between gap-1.5 rounded-full border border-input/50 bg-input/15 px-3.5 text-sm text-foreground/90 outline-none select-none transition-colors hover:border-primary/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
          className
        )}
      >
        <span className={cn("truncate", !cur && "text-muted-foreground")}>{cur?.label ?? placeholder}</span>
        <ChevronDown className="pointer-events-none size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[popup-open]/trigger:rotate-180" />
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner sideOffset={8} align={align} className="isolate z-50">
          <SelectPrimitive.Popup
            className={cn(
              "w-(--anchor-width) min-w-40 max-h-(--available-height) origin-(--transform-origin) overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border border-white/20 bg-popover/75 text-popover-foreground shadow-[0_16px_48px_-12px_oklch(0_0_0/0.45)] backdrop-blur-2xl backdrop-saturate-180 duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
              popupClassName
            )}
          >
            <SelectPrimitive.List className="p-1">
              {items.map((it) => (
                <SelectPrimitive.Item
                  key={it.value}
                  value={it.value}
                  className="flex w-full cursor-default items-center gap-2 rounded-xl py-2 pr-2.5 pl-3 text-sm outline-hidden select-none data-highlighted:bg-primary/12 data-highlighted:text-primary"
                >
                  <SelectPrimitive.ItemText className="flex-1 truncate text-left">{it.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator
                    render={<span className="pointer-events-none flex size-4 shrink-0 items-center justify-center" />}
                  >
                    <Check className="size-4 text-primary" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
