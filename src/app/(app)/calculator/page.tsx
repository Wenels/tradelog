import { PhasePlaceholder } from "@/components/ui/phase-placeholder";

export default function CalculatorPage() {
  return (
    <PhasePlaceholder
      title="Position Size Calculator"
      phase="Phase 2"
      description="Standalone lot sizing calculator pre-filled from your selected account balance and symbol pip sizes."
      plannedFeatures={[
        "Inputs: account balance (starting balance + closed P&L), risk %, symbol, entry & SL price (or SL pips)",
        "Read-only live outputs: dollar risk, SL distance in pips, suggested lot size rounded down to 0.01 step, pip value, and actual dollar risk",
        "Minimum lot (0.01) and max_risk_per_trade_usd guardrail warnings",
      ]}
    />
  );
}
