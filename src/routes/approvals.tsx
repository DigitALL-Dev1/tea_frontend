import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/tea/app-shell";
import { PendingBidRequests } from "@/components/tea/pending-bid-requests";
import { CeoStageApprovals } from "@/components/tea/ceo-stage-approvals";
import { TechnicalReviews } from "@/components/tea/technical-reviews";
import { useRole } from "@/components/tea/role-context";

export const Route = createFileRoute("/approvals")({
  head: () => ({
    meta: [
      { title: "My approvals | TEA – GREEN DigitALL" },
      {
        name: "description",
        content: "Decisions waiting for you: approve, return or reject with a reason.",
      },
    ],
  }),
  component: ApprovalsPage,
});

function ApprovalsPage() {
  const { username } = useRole();

  return (
    <div>
      <PageHeader title="Approvals" />
      {username === "bernard" && (
        <>
          <CeoStageApprovals />
          <PendingBidRequests />
        </>
      )}
      {/* Step 7 · Technical review (S09): anyone who didn't prepare a proposal can review it */}
      <TechnicalReviews />
    </div>
  );
}
