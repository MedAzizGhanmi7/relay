import { WorkspacePageSkeleton } from "@/components/app/page-skeleton";

export default function NewHandoffLoading() {
  return (
    <WorkspacePageSkeleton maxWidth="max-w-4xl" cards={0} showList={true} />
  );
}
