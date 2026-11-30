import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function TradesPage() {
  return (
    <PhasePlaceholder
      title="Trades List"
      phase="Phase 2"
      description="Sortable, filterable trade history with Demo/Live account isolation and untagged CSV import indicators."
      plannedFeatures={[
        "Filter by account, entry type, 4H bias, session, mistake tag, emotion tag, result, and Untagged trades",
        "Entry screenshot thumbnail per row (added in Phase 3)",
        "Click any trade row to view full execution, psychology, and gallery details",
      ]}
    />
  );
}
