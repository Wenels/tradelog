import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function SettingsPage() {
  return (
    <PhasePlaceholder
      title="Settings, Import & Export"
      phase="Phase 8"
      description="Configure symbol pip sizes, risk guardrails, custom mistake tags, Exness CSV import, and backups."
      plannedFeatures={[
        "Editable pip size per symbol (XAUUSD = 0.1, EURUSD = 0.0001, GBPAUD = 0.0001)",
        "Max risk per trade, max daily loss, max trades per day, and custom mistake tags",
        "Exness CSV import (with duplicate prevention), full CSV backup export, and 1 GB storage usage indicator",
      ]}
    />
  );
}
