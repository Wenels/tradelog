import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function ReviewsPage() {
  return (
    <PhasePlaceholder
      title="Daily & Weekly Reviews"
      phase="Phase 7"
      description="End-of-day accountability calendar and automated weekly performance summaries."
      plannedFeatures={[
        "Daily review form (market condition, rules score 1-5, what went well / to improve) with green/red calendar",
        "Weekly review auto-summary: total trades, plan-followed %, top 3 mistakes, loss-linked emotions, best/worst day",
        "Save 'One thing to improve next week' directly as a weekly reflection",
      ]}
    />
  );
}
