import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function NewTradePage() {
  return (
    <PhasePlaceholder
      title="Log Trade"
      phase="Phase 2"
      description="Fast grouped trade entry form with built-in position size calculator, auto-pips, and R-multiple calculation."
      plannedFeatures={[
        "Grouped sections: Trade details, Context (4H bias, session, entry type, zone), Management, Pre-trade checklist, and Psychology",
        "Live position size calculator with XAUUSD 100 oz contract math, round-down lot step (0.01), and Use this lot size button",
        "Auto-calculated sl_pips, tp_pips, risk_usd (with override), risk %, and r_multiple",
      ]}
    />
  );
}
