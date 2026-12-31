"use client";

import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useThemeContext } from "@/providers/theme-provider";

export function ThemeToggle() {
  const { theme, toggle } = useThemeContext();
  const next = theme === "dark" ? "light" : "dark";

  return (
    <Tooltip label={`Switch to ${next} mode`}>
      <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label={`Switch to ${next} mode`}>
        {theme === "dark" ? <Sun /> : <Moon />}
      </Button>
    </Tooltip>
  );
}
