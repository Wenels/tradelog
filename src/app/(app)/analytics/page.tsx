import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function AnalyticsPage() {
  return (
    <PhasePlaceholder
      title="System Edge Analytics"
      phase="Phase 5"
      description="Discover whether your 4H bias + 15M zone system has a real R-multiple edge."
      plannedFeatures={[
        "Performance by entry_type, session, direction, htf_bias, and Untagged CSV trades",
        "Recent 4H bias flip vs mid-trend comparison and planned R:R vs achieved R",
        "BE hit but price later reached TP cost tracker, plan-followed vs not, day/hour heatmap, and streaks",
      ]}
    />
  );
}
