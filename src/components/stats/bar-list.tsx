"use client";

// Client Component because Progress needs a FUNCTION prop (getAriaValueText). Functions can't be
// serialized from a Server Component to a Client Component; created here, in the browser, they
// never cross that boundary. Only `items` and `unit` (plain data) are passed in from the server.

import { Progress, ProgressLabel } from "@/components/ui/progress";

export type BarItem = { key: string; label: string; count: number };

/**
 * A horizontal bar per item, using shadcn's Progress (Base UI) as the bar. One series, one hue
 * (primary), and the count is always written as text, so nothing depends on color alone.
 * Bars are scaled to the LARGEST item (max), so the biggest one fills the track.
 */
export function BarList({ items, unit }: { items: BarItem[]; unit: string }) {
  const max = Math.max(1, ...items.map((item) => item.count));

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.key}>
          <Progress
            value={item.count}
            max={max}
            // Screen readers hear "5 entries" instead of a meaningless percentage.
            getAriaValueText={() => `${item.count} ${unit}`}
            className="gap-1.5"
          >
            <ProgressLabel className="font-normal">{item.label}</ProgressLabel>
            <span className="ml-auto text-sm text-muted-foreground tabular-nums">{item.count}</span>
          </Progress>
        </li>
      ))}
    </ul>
  );
}
