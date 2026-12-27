import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

// shadcn ButtonGroup: joins sibling buttons with seamless rounded/border seams.
export function ButtonGroup({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "inline-flex items-stretch [&>*:not(:first-child)]:rounded-l-none [&>*:not(:last-child)]:rounded-r-none [&>*:not(:last-child)]:border-r [&>*:not(:last-child)]:border-line",
        className,
      )}
      {...props}
    />
  );
}
