import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AccountRow, TradeRow } from "../../types/database.ts";
import {
  DEFAULT_PDF_WATERMARK,
  generateTradingReportPdf,
} from "./pdf-report.ts";

describe("PDF trading performance report generator", () => {
  it("renders multi-page PDF with charts, tables, and Samuel maina gachuru watermark", () => {
    const accounts: AccountRow[] = [
      {
        id: "acc1",
        user_id: "u1",
        name: "Equity Edge Prop",
        type: "live",
        broker: "Exness",
        starting_balance: 1000,
        currency: "USD",
        is_archived: false,
        created_at: "2026-12-01T00:00:00Z",
      },
    ];

    const trades: TradeRow[] = [
      {
        id: "t1",
        user_id: "u1",
        account_id: "acc1",
        symbol: "XAUUSD",
        direction: "sell",
        lot_size: 0.03,
        open_time: "2026-12-18T07:00:00Z",
        close_time: "2026-12-18T10:00:00Z",
        entry_price: 2650,
        exit_price: 2630,
        stop_loss: 2655,
        take_profit: 2630,
        pnl_usd: 101,
        sl_pips: 50,
        tp_pips: 200,
        risk_usd: 33,
        r_multiple: 3.06,
        session: "London",
        htf_bias: "bearish",
        bias_flip_recent: false,
        entry_type: "FVG",
        zone_correct: true,
        liquidity_target: true,
        be_hit: false,
        partial_taken: true,
        reached_tp_after_exit: false,
        checklist_passed: true,
        checklist_items: { htf_bias_confirmed: true },
        followed_plan: true,
        mental_state_before: 2,
        emotion_tags_before: ["calm"],
        emotion_tags_after: ["relieved"],
        what_i_felt_during: null,
        mistake_tags: [],
        mistake_explanation: null,
        lesson_learned: "Wait for 15M zone",
        notes: "Clean setup",
        is_sample: false,
        import_hash: null,
        created_at: "2026-12-18T07:00:00Z",
        updated_at: "2026-12-18T10:00:00Z",
      },
      {
        id: "t2",
        user_id: "u1",
        account_id: "acc1",
        symbol: "XAUUSD",
        direction: "sell",
        lot_size: 0.05,
        open_time: "2026-12-22T06:45:00Z",
        close_time: null,
        entry_price: 2640,
        exit_price: 2648,
        stop_loss: 2648,
        take_profit: 2620,
        pnl_usd: -81.09,
        sl_pips: 80,
        tp_pips: 200,
        risk_usd: 100.95,
        r_multiple: -0.8,
        session: "London",
        htf_bias: "bearish",
        bias_flip_recent: false,
        entry_type: "Liquidity Sweep",
        zone_correct: false,
        liquidity_target: true,
        be_hit: false,
        partial_taken: false,
        reached_tp_after_exit: false,
        checklist_passed: false,
        checklist_items: {},
        followed_plan: false,
        mental_state_before: 4,
        emotion_tags_before: ["impatient"],
        emotion_tags_after: ["frustrated"],
        what_i_felt_during: "Rushed entry",
        mistake_tags: ["skipped checklist"],
        mistake_explanation: "Entered early",
        lesson_learned: "Respect checklist",
        notes: null,
        is_sample: false,
        import_hash: null,
        created_at: "2026-12-22T06:45:00Z",
        updated_at: "2026-12-22T07:00:00Z",
      },
    ];

    const res = generateTradingReportPdf({
      trades,
      accounts,
      scopeAccountId: "acc1",
      timezone: "Africa/Nairobi",
      breakevenThresholdUsd: 0.5,
      download: false,
    });

    assert.equal(res.tradeCount, 2);
    assert.equal(res.closedCount, 2);
    assert.ok(res.pageCount >= 4);

    const pdfHeader = Buffer.from(res.bytes.slice(0, 5)).toString("ascii");
    assert.equal(pdfHeader, "%PDF-");

    const pdfText = Buffer.from(res.bytes).toString("latin1");
    assert.ok(pdfText.includes(DEFAULT_PDF_WATERMARK));
    assert.ok(pdfText.includes("TradeLog Performance Report"));
    assert.ok(pdfText.includes("Liquidity Sweep"));
  });
});
