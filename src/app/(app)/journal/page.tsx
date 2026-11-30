import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function JournalPage() {
  return (
    <PhasePlaceholder
      title="Trading Journal"
      phase="Phase 6"
      description="Free-form reflections with calendar view, search, mood tracking, and guided prompts."
      plannedFeatures={[
        "Entry types: general, weekly reflection, after a big win, after a big loss, pre-live-trading commitment",
        "Built-in writing prompts to surface emotional triggers and rule breaks",
        "Calendar filter and keyword search",
      ]}
    />
  );
}
