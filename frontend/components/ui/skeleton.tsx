import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("kb-skeleton rounded-xl border border-border/50", className)}
      {...props}
    />
  );
}
