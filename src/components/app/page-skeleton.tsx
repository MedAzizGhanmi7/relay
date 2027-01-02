import { cn } from "@/lib/utils";

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-2xl bg-paper-deep/80 motion-reduce:animate-none",
        className,
      )}
    />
  );
}

/**
 * Shared loading placeholder for workspace pages. Mirrors the typical page
 * rhythm (eyebrow, headline, card grid) so navigation feels instant without
 * shifting the layout.
 */
export function WorkspacePageSkeleton({
  maxWidth = "max-w-6xl",
  cards = 3,
  showList = true,
}: {
  maxWidth?: string;
  cards?: number;
  showList?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "mx-auto w-full px-5 py-8 sm:px-8 lg:px-10 lg:py-10",
        maxWidth,
      )}
    >
      <span className="sr-only">Loading…</span>
      <SkeletonBlock className="h-3 w-24 rounded-full" />
      <SkeletonBlock className="mt-4 h-11 w-2/3 max-w-md rounded-xl" />
      <SkeletonBlock className="mt-4 h-4 w-full max-w-xl rounded-full" />
      {cards > 0 ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: cards }).map((_, index) => (
            <SkeletonBlock key={index} className="h-36 rounded-[1.5rem]" />
          ))}
        </div>
      ) : null}
      {showList ? (
        <div className="mt-6 space-y-3">
          <SkeletonBlock className="h-24 rounded-[1.5rem]" />
          <SkeletonBlock className="h-24 rounded-[1.5rem]" />
        </div>
      ) : null}
    </div>
  );
}
