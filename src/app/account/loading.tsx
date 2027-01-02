import { SkeletonBlock } from "@/components/app/page-skeleton";

export default function AccountLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading account settings…</span>
      <SkeletonBlock className="h-3 w-20 rounded-full" />
      <SkeletonBlock className="mt-4 h-11 w-64 rounded-xl" />
      <SkeletonBlock className="mt-4 h-4 w-full max-w-lg rounded-full" />
      <div className="mt-8 space-y-6">
        <SkeletonBlock className="h-64 rounded-[1.75rem]" />
        <SkeletonBlock className="h-72 rounded-[1.75rem]" />
      </div>
    </div>
  );
}
