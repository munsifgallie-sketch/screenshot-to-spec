import { PRIORITY_LABEL } from "@/lib/ai";
import type { Priority } from "@/lib/types";
import { cn } from "@/lib/utils";

const STYLES: Record<Priority, string> = {
  high: "bg-primary-soft text-primary",
  medium: "bg-warning-soft text-warning",
  low: "bg-navy-soft text-navy",
};

export const PRIORITY_BAR: Record<Priority, string> = {
  high: "bg-primary",
  medium: "bg-warning",
  low: "bg-navy/50",
};

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        STYLES[priority],
        className,
      )}
    >
      {PRIORITY_LABEL[priority]}
    </span>
  );
}
