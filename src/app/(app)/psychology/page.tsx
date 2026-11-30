import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function PsychologyPage() {
  return (
    <PhasePlaceholder
      title="Psychology, Weaknesses & Rules"
      phase="Phase 6"
      description="Track emotional patterns, mistake R-costs, recurring weaknesses, and pre-trade rules to remember."
      plannedFeatures={[
        "Win rate and average R by emotion tag before entry, plus total R lost per mistake tag",
        "Performance after consecutive losses and mental state trend over time",
        "Weaknesses tracker with auto-counted weekly/monthly mistake occurrences and progress chart, plus Rules to Remember",
      ]}
    />
  );
}
