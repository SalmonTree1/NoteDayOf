import type { ComponentProps, HTMLAttributes } from "react";
import { Button } from "./button";
import { cn } from "../../lib/utils";

// shadcn InputGroup: one cohesive bordered bar for an input + addons/actions.
export function InputGroup({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex w-full items-stretch rounded-md border border-line bg-field transition focus-within:outline-1 focus-within:outline-muted",
        className,
      )}
      {...props}
    />
  );
}

export function InputGroupAddon({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex shrink-0 items-center px-2.5 font-mono text-[11px] text-faint sm:text-[12px]", className)}
      {...props}
    />
  );
}

export function InputGroupButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      size="sm"
      variant="ghost"
      className={cn("whitespace-nowrap shrink-0 rounded-l-none rounded-r-md px-3", className)}
      {...props}
    />
  );
}
