"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetTitle = DialogPrimitive.Title;
export const SheetDescription = DialogPrimitive.Description;

type Side = "right" | "left" | "bottom";

const sideClasses: Record<Side, string> = {
  right: "inset-y-0 right-0 h-full w-[min(88vw,21rem)] border-l animate-slide-right",
  left: "inset-y-0 left-0 h-full w-[min(88vw,21rem)] border-r animate-slide-left",
  bottom:
    "inset-x-0 bottom-0 max-h-[85dvh] w-full rounded-t-2xl border-t animate-slide-up",
};

/**
 * A side drawer built on Radix Dialog. Used for the mobile navigation menu and
 * any panel that should slide in from an edge.
 */
export function SheetContent({
  side = "right",
  className,
  children,
  closeLabel = "Close panel",
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { side?: Side; closeLabel?: string }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="animate-fade fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
      <DialogPrimitive.Content
        className={cn(
          "fixed z-[80] flex flex-col overflow-hidden border-border bg-elevated shadow-2xl outline-none",
          sideClasses[side],
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label={closeLabel}
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none"
        >
          <X className="size-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
