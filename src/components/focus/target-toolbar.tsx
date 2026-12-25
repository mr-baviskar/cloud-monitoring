"use client";

import { Check, Copy, Eraser, ExternalLink, Pause, Play, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { INTERVAL_PRESETS } from "@/lib/config";
import type { Target } from "@/lib/types";
import { useMonitor } from "@/providers/monitor-provider";

export function TargetToolbar({ target }: { target: Target }) {
  const { updateTarget, toggleTarget, checkNow, clearHistory, removeTarget, pending } = useMonitor();
  const [copied, setCopied] = useState(false);
  const busy = Boolean(pending[target.id]);

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(target.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label className="font-mono text-[0.6rem] uppercase tracking-[0.16em] text-muted-foreground">
          display name
        </label>
        <input
          value={target.name}
          onChange={(event) => updateTarget(target.id, { name: event.target.value })}
          aria-label="Display name"
          className="w-full max-w-md rounded-lg border border-border bg-surface-2/60 px-3 py-2 text-sm font-medium text-foreground outline-none transition-colors focus:border-primary/60"
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate rounded-lg border border-border bg-surface/50 px-3 py-2 font-mono text-xs text-muted-foreground">
          {target.url}
        </span>
        <Tooltip label={copied ? "Copied" : "Copy URL"}>
          <Button variant="outline" size="icon-sm" onClick={copyUrl} aria-label="Copy URL">
            {copied ? <Check className="text-success" /> : <Copy />}
          </Button>
        </Tooltip>
        <Tooltip label="Open in new tab">
          <a href={target.url} target="_blank" rel="noreferrer">
            <Button variant="outline" size="icon-sm" aria-label="Open URL in new tab">
              <ExternalLink />
            </Button>
          </a>
        </Tooltip>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[0.6rem] uppercase tracking-[0.16em] text-muted-foreground">
            every
          </span>
          <Segmented
            size="sm"
            aria-label="Check interval"
            value={String(target.intervalMs)}
            onChange={(value) => updateTarget(target.id, { intervalMs: Number(value) })}
            options={INTERVAL_PRESETS.map((preset) => ({
              value: String(preset.value),
              label: preset.label,
            }))}
          />
        </div>

        <Switch
          checked={target.enabled}
          onCheckedChange={() => toggleTarget(target.id)}
          label={target.enabled ? "active" : "paused"}
        />

        <div className="ml-auto flex items-center gap-1.5">
          <Button
            variant="subtle"
            size="sm"
            className="gap-1.5"
            disabled={busy}
            onClick={() => checkNow(target.id)}
          >
            <RefreshCw className={busy ? "animate-spin" : undefined} />
            Check now
          </Button>
          <Tooltip label="Clear history">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear history"
              onClick={() => clearHistory(target.id)}
            >
              <Eraser />
            </Button>
          </Tooltip>
          <Tooltip label={target.enabled ? "Pause" : "Resume"}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={target.enabled ? "Pause checks" : "Resume checks"}
              onClick={() => toggleTarget(target.id)}
            >
              {target.enabled ? <Pause /> : <Play />}
            </Button>
          </Tooltip>

          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-danger"
                aria-label="Stop monitoring"
              >
                <Trash2 />
              </Button>
            </DialogTrigger>
            <DialogContent className="p-5">
              <DialogTitle className="text-sm font-semibold text-foreground">
                Stop monitoring this URL?
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                <span className="font-mono text-foreground">{target.name}</span> and its entire check
                history will be removed from this browser. This cannot be undone.
              </DialogDescription>
              <div className="mt-5 flex justify-end gap-2">
                <DialogClose asChild>
                  <Button variant="ghost" size="sm">
                    Cancel
                  </Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button variant="danger" size="sm" onClick={() => removeTarget(target.id)}>
                    <Trash2 />
                    Remove
                  </Button>
                </DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}
