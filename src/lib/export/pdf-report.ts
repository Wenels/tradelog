import { GState, jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { AccountRow, TradeRow } from "@/types/database";
import {
  analyzeAfterConsecutiveLosses,
  analyzeBreakevenCost,
  analyzeEmotionsBefore,
  analyzeMentalState,
  analyzeMistakeCosts,
  analyzePlannedVsAchievedRR,
  buildDashboardBreakdowns,
  buildEdgeAnalytics,
  buildEquityCurve,
  buildTimeHeatmap,
  calculateAccountBalance,
  DEFAULT_BREAKEVEN_USD,
  getTodayDateKeyInTimezone,
  normalizeClosedTrades,
  summarizeDashboardStats,
  type AnalyticsTradeInput,
  type ClosedAnalyticsTrade,
  type ClosedPsychologyTrade,
  type GroupPerformanceMetrics,
  type PieSliceItem,
} from "../trading/calculations.ts";

export const DEFAULT_PDF_WATERMARK = "Samuel maina gachuru";

type PdfReportParams = {
  trades: TradeRow[];
  accounts: AccountRow[];
  scopeAccountId: string; // "ALL" or account UUID
  timezone: string;
  breakevenThresholdUsd?: number;
  includeSample?: boolean;
  watermarkText?: string;
  download?: boolean;
};

type Rgb = [number, number, number];

const SLATE_900: Rgb = [15, 23, 42];
const SLATE_700: Rgb = [51, 65, 85];
const SLATE_500: Rgb = [100, 116, 139];
const SLATE_300: Rgb = [203, 213, 225];
const SLATE_100: Rgb = [241, 245, 249];
const SLATE_50: Rgb = [248, 250, 252];
const EMERALD: Rgb = [5, 150, 105];
const ROSE: Rgb = [225, 29, 72];
const SKY: Rgb = [2, 132, 199];
const AMBER: Rgb = [217, 119, 6];
const WHITE: Rgb = [255, 255, 255];

const PAGE_W = 210; // A4 portrait mm
const PAGE_H = 297;
const MARGIN = 14;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_SAFE_Y = PAGE_H - 18;

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [100, 116, 139];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return [100, 116, 139];
  return [r, g, b];
}

function fmtSignedUsd(val: number): string {
  const abs = Math.abs(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (val > 0) return `+$${abs}`;
  if (val < 0) return `-$${abs}`;
  return `$${abs}`;
}

function fmtUsd(val: number): string {
  return `$${val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedR(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return "-";
  return `${val > 0 ? "+" : ""}${val.toFixed(2)}R`;
}

function fmtPf(pf: number | null): string {
  if (pf == null) return "-";
  if (pf === Infinity) return "Inf";
  return pf.toFixed(2);
}

function fmtDateShort(iso: string | null | undefined, tz: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return iso.slice(0, 16);
  }
}

function getLastTableBottomY(doc: jsPDF): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? 40;
}

function drawSectionHeading(
  doc: jsPDF,
  x: number,
  y: number,
  title: string,
  subtitle?: string
): number {
  doc.setFillColor(...EMERALD);
  doc.rect(x, y - 3.2, 2.2, 4.4, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_900);
  doc.text(title, x + 4.5, y);

  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_500);
    doc.text(subtitle, x + 4.5, y + 4.5);
    return y + 8;
  }
  return y + 4.5;
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  if (currentY + neededHeight <= BOTTOM_SAFE_Y) {
    return currentY;
  }
  doc.addPage();
  return 20;
}

function drawKpiCard(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    value: string;
    sub: string;
    accent?: Rgb;
    valueColor?: Rgb;
  }
) {
  const { x, y, w, h, label, value, sub, accent = SKY, valueColor = SLATE_900 } =
    opts;

  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, h, 2, 2, "FD");

  // Left accent bar
  doc.setFillColor(...accent);
  doc.roundedRect(x, y, 1.6, h, 0.8, 0.8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_500);
  doc.text(label.toUpperCase(), x + 4, y + 4.8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...valueColor);
  doc.text(value, x + 4, y + 11.2, { maxWidth: w - 6 });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_500);
  doc.text(sub, x + 4, y + 16.2, { maxWidth: w - 6 });
}

function drawEquityAndDrawdownCharts(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  startingBalance: number,
  points: ReturnType<typeof buildEquityCurve>
): number {
  const eqH = 54;
  const ddH = 26;

  // Equity Card
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, eqH, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text("Account Balance Equity Curve ($)", x + 4, y + 5.5);

  if (points.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_500);
    doc.text(
      "No closed trades available in this scope to plot an equity curve.",
      x + w / 2,
      y + eqH / 2,
      { align: "center" }
    );
    return y + eqH + 4;
  }

  const series = [
    { label: "Start", bal: startingBalance, dd: 0 },
    ...points.map((p) => ({
      label: `#${p.index}`,
      bal: p.balanceUsd,
      dd: p.drawdownUsd,
    })),
  ];

  const balances = series.map((s) => s.bal);
  const rawMin = Math.min(...balances);
  const rawMax = Math.max(...balances);
  const span = Math.max(10, rawMax - rawMin);
  const minY = rawMin - span * 0.12;
  const maxY = rawMax + span * 0.12;
  const rangeY = Math.max(1, maxY - minY);

  const plotX = x + 18;
  const plotY = y + 9;
  const plotW = w - 23;
  const plotH = eqH - 16;

  const mapX = (i: number) =>
    series.length <= 1 ? plotX : plotX + (i / (series.length - 1)) * plotW;
  const mapY = (val: number) =>
    plotY + plotH - ((val - minY) / rangeY) * plotH;

  // Grid lines & Y-axis ticks
  const gridSteps = 3;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  for (let s = 0; s <= gridSteps; s++) {
    const val = minY + (rangeY * s) / gridSteps;
    const gy = mapY(val);
    doc.setDrawColor(232, 236, 242);
    doc.setLineWidth(0.2);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setTextColor(...SLATE_500);
    doc.text(fmtUsd(val), plotX - 2, gy + 1, { align: "right" });
  }

  // Starting balance reference dashed line
  const startRefY = mapY(startingBalance);
  doc.setDrawColor(...SLATE_500);
  doc.setLineWidth(0.25);
  doc.line(plotX, startRefY, plotX + plotW, startRefY);

  const endBal = series[series.length - 1].bal;
  const lineColor: Rgb = endBal >= startingBalance ? EMERALD : ROSE;

  // Shaded area under curve
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity: 0.14 }));
  doc.setFillColor(...lineColor);
  doc.moveTo(mapX(0), plotY + plotH);
  for (let i = 0; i < series.length; i++) {
    doc.lineTo(mapX(i), mapY(series[i].bal));
  }
  doc.lineTo(mapX(series.length - 1), plotY + plotH);
  doc.close();
  doc.fill();
  doc.restoreGraphicsState();

  // Equity line
  doc.setDrawColor(...lineColor);
  doc.setLineWidth(0.65);
  for (let i = 0; i < series.length - 1; i++) {
    doc.line(
      mapX(i),
      mapY(series[i].bal),
      mapX(i + 1),
      mapY(series[i + 1].bal)
    );
  }

  // Data markers (when <= 35 points)
  if (series.length <= 35) {
    doc.setFillColor(...lineColor);
    for (let i = 1; i < series.length; i++) {
      doc.circle(mapX(i), mapY(series[i].bal), 0.75, "F");
    }
  }

  // Header callout
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_700);
  doc.text(
    `Start: ${fmtUsd(startingBalance)}  |  Peak: ${fmtUsd(rawMax)}  |  Current: ${fmtUsd(endBal)}`,
    x + w - 4,
    y + 5.5,
    { align: "right" }
  );

  // X-axis first & last date labels
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text(points[0].dateKey, plotX, y + eqH - 2);
  doc.text(points[points.length - 1].dateKey, plotX + plotW, y + eqH - 2, {
    align: "right",
  });

  // Drawdown chart card below
  const ddY = y + eqH + 3;
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, ddY, w, ddH, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_900);
  doc.text("Drawdown Depth ($ Peak-to-Trough)", x + 4, ddY + 5);

  const maxDd = Math.max(1, ...points.map((p) => p.drawdownUsd));
  const ddPlotX = x + 18;
  const ddPlotY = ddY + 7.5;
  const ddPlotW = w - 23;
  const ddPlotH = ddH - 11;

  doc.setDrawColor(232, 236, 242);
  doc.setLineWidth(0.2);
  doc.line(ddPlotX, ddPlotY, ddPlotX + ddPlotW, ddPlotY);
  doc.line(ddPlotX, ddPlotY + ddPlotH, ddPlotX + ddPlotW, ddPlotY + ddPlotH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text("$0", ddPlotX - 2, ddPlotY + 1.5, { align: "right" });
  doc.text(`-${fmtUsd(maxDd)}`, ddPlotX - 2, ddPlotY + ddPlotH, {
    align: "right",
  });

  const barSlotW = ddPlotW / Math.max(1, points.length);
  const barW = Math.max(0.8, Math.min(4, barSlotW * 0.72));
  doc.setFillColor(...ROSE);
  for (let i = 0; i < points.length; i++) {
    const ddVal = points[i].drawdownUsd;
    if (ddVal <= 0) continue;
    const h = (ddVal / maxDd) * ddPlotH;
    const bx = ddPlotX + i * barSlotW + (barSlotW - barW) / 2;
    doc.rect(bx, ddPlotY, barW, h, "F");
  }

  return ddY + ddH + 5;
}

function drawDonutChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    slices: PieSliceItem[];
  }
) {
  const { x, y, w, h, title, slices } = opts;

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, h, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_900);
  doc.text(title, x + 3.5, y + 5.2);

  if (slices.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text("No trades", x + w / 2, y + h / 2, { align: "center" });
    return;
  }

  const total = slices.reduce((acc, s) => acc + s.count, 0);
  const cx = x + 16;
  const cy = y + 23;
  const outerR = 11.5;
  const innerR = 6.2;

  let startAngle = -Math.PI / 2;
  for (const slice of slices) {
    const sweep = (slice.count / Math.max(1, total)) * Math.PI * 2;
    const endAngle = startAngle + sweep;
    const steps = Math.max(3, Math.ceil((sweep * 180) / Math.PI / 4));

    doc.setFillColor(...hexToRgb(slice.color));
    doc.moveTo(cx, cy);
    for (let s = 0; s <= steps; s++) {
      const theta = startAngle + (sweep * s) / steps;
      doc.lineTo(
        cx + Math.cos(theta) * outerR,
        cy + Math.sin(theta) * outerR
      );
    }
    doc.close();
    doc.fill();

    // Subtle white separator
    if (slices.length > 1) {
      doc.setDrawColor(...WHITE);
      doc.setLineWidth(0.35);
      doc.line(
        cx,
        cy,
        cx + Math.cos(startAngle) * outerR,
        cy + Math.sin(startAngle) * outerR
      );
    }

    startAngle = endAngle;
  }

  // Hollow inner ring
  doc.setFillColor(...WHITE);
  doc.circle(cx, cy, innerR, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_900);
  doc.text(String(total), cx, cy + 1, { align: "center" });

  // Legend on the right side
  const legX = x + 31;
  let legY = y + 12.5;
  for (const slice of slices.slice(0, 5)) {
    doc.setFillColor(...hexToRgb(slice.color));
    doc.circle(legX + 1.2, legY - 1, 1.2, "F");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_700);
    const label = `${slice.name}: ${slice.count} (${slice.percent.toFixed(0)}%)`;
    doc.text(label, legX + 3.8, legY, { maxWidth: w - 36 });
    legY += 5.2;
  }
}

function drawHorizontalMetricBars(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    title: string;
    subtitle?: string;
    items: Array<{
      label: string;
      value: number;
      formattedValue: string;
      detail: string;
    }>;
    emptyText: string;
  }
): number {
  const { x, y, w, title, subtitle, items, emptyText } = opts;
  const shown = items.slice(0, 8);
  const cardH = Math.max(24, 14 + shown.length * 7.5);

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, cardH, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text(title, x + 4, y + 5.5);

  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_500);
    doc.text(subtitle, x + w - 4, y + 5.5, { align: "right" });
  }

  if (shown.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text(emptyText, x + 4, y + 14);
    return y + cardH + 4;
  }

  const maxAbs = Math.max(0.01, ...shown.map((i) => Math.abs(i.value)));
  const labelW = 42;
  const valueW = 36;
  const trackX = x + 4 + labelW;
  const trackW = w - 8 - labelW - valueW;
  const zeroX = trackX + trackW / 2;

  // Center baseline
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.line(zeroX, y + 10, zeroX, y + cardH - 3);

  let rowY = y + 13;
  for (const item of shown) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_700);
    doc.text(item.label, x + 4, rowY, { maxWidth: labelW - 2 });

    // Background track
    doc.setFillColor(...SLATE_100);
    doc.rect(trackX, rowY - 3, trackW, 3.8, "F");

    const barLen = (Math.abs(item.value) / maxAbs) * (trackW / 2);
    const color: Rgb = item.value >= 0 ? EMERALD : ROSE;
    doc.setFillColor(...color);
    if (item.value >= 0) {
      doc.rect(zeroX, rowY - 3, Math.max(0.8, barLen), 3.8, "F");
    } else {
      doc.rect(zeroX - Math.max(0.8, barLen), rowY - 3, Math.max(0.8, barLen), 3.8, "F");
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...color);
    doc.text(`${item.formattedValue} (${item.detail})`, x + w - 4, rowY, {
      align: "right",
    });

    rowY += 7.5;
  }

  return y + cardH + 4;
}

function drawWeekdayVerticalBars(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  weekdays: Array<{ label: string; count: number; netPnlUsd: number }>
): number {
  const cardH = 44;
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, cardH, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text("Day-of-Week Net P&L Breakdown (Mon - Sun)", x + 4, y + 5.5);

  const plotX = x + 16;
  const plotY = y + 10;
  const plotW = w - 20;
  const plotH = 24;
  const zeroY = plotY + plotH / 2;

  const maxAbs = Math.max(1, ...weekdays.map((d) => Math.abs(d.netPnlUsd)));

  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.25);
  doc.line(plotX, zeroY, plotX + plotW, zeroY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text(`+${fmtUsd(maxAbs)}`, plotX - 2, plotY + 2, { align: "right" });
  doc.text("$0", plotX - 2, zeroY + 1, { align: "right" });
  doc.text(`-${fmtUsd(maxAbs)}`, plotX - 2, plotY + plotH, { align: "right" });

  const slotW = plotW / Math.max(1, weekdays.length);
  const barW = Math.min(14, slotW * 0.55);

  weekdays.forEach((day, idx) => {
    const cx = plotX + idx * slotW + slotW / 2;
    const bx = cx - barW / 2;

    if (day.count > 0 && day.netPnlUsd !== 0) {
      const h = (Math.abs(day.netPnlUsd) / maxAbs) * (plotH / 2);
      const isPos = day.netPnlUsd > 0;
      doc.setFillColor(...(isPos ? EMERALD : ROSE));
      doc.rect(bx, isPos ? zeroY - h : zeroY, barW, Math.max(1, h), "F");
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_700);
    doc.text(day.label, cx, y + cardH - 5.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    doc.setTextColor(
      ...(day.netPnlUsd > 0 ? EMERALD : day.netPnlUsd < 0 ? ROSE : SLATE_500)
    );
    const valStr =
      day.count > 0 ? `${fmtSignedUsd(day.netPnlUsd)} (${day.count}t)` : "-";
    doc.text(valStr, cx, y + cardH - 2, { align: "center" });
  });

  return y + cardH + 5;
}

function groupMetricsRows(rows: GroupPerformanceMetrics[]) {
  return rows.map((r) => [
    r.label,
    String(r.count),
    r.winRatePercent != null ? `${r.winRatePercent.toFixed(1)}%` : "-",
    fmtSignedR(r.averageR),
    r.rSampleCount > 0 ? fmtSignedR(r.totalR) : "-",
    fmtPf(r.profitFactor),
    fmtSignedUsd(r.netPnlUsd),
  ]);
}

function applyWatermarkAndChromeToAllPages(
  doc: jsPDF,
  opts: {
    watermarkText: string;
    scopeLabel: string;
    generatedAtLabel: string;
  }
) {
  const totalPages = doc.getNumberOfPages();
  const watermark = opts.watermarkText.trim() || DEFAULT_PDF_WATERMARK;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Repeating diagonal translucent watermark behind/across every page
    doc.saveGraphicsState();
    doc.setGState(new GState({ opacity: 0.075 }));
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(71, 85, 105);

    const rows = [78, 152, 226];
    const cols = [60, 150];
    for (const ry of rows) {
      for (const cx of cols) {
        doc.text(watermark, cx, ry, {
          angle: 32,
          align: "center",
        });
      }
    }
    doc.restoreGraphicsState();

    // Subtle running footer on every page
    doc.setDrawColor(...SLATE_300);
    doc.setLineWidth(0.25);
    doc.line(MARGIN, PAGE_H - 12, PAGE_W - MARGIN, PAGE_H - 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text(
      `TradeLog Analytics Report  ·  ${opts.scopeLabel}  ·  ${watermark}`,
      MARGIN,
      PAGE_H - 7.5
    );
    doc.text(
      `Page ${p} of ${totalPages}  ·  ${opts.generatedAtLabel}`,
      PAGE_W - MARGIN,
      PAGE_H - 7.5,
      { align: "right" }
    );
  }
}

/**
 * Generates and downloads a multi-page vector PDF report containing KPI cards,
 * equity/drawdown charts, distribution donuts, system edge & psychology charts/tables,
 * complete trade ledger, and a diagonal watermark on every page.
 */
export function generateTradingReportPdf(params: PdfReportParams): {
  filename: string;
  tradeCount: number;
  closedCount: number;
  pageCount: number;
  bytes: Uint8Array;
} {
  const {
    trades,
    accounts,
    scopeAccountId,
    timezone,
    breakevenThresholdUsd = DEFAULT_BREAKEVEN_USD,
    includeSample = false,
    watermarkText = DEFAULT_PDF_WATERMARK,
    download = true,
  } = params;

  const scopedAccounts =
    scopeAccountId === "ALL"
      ? accounts
      : accounts.filter((a) => a.id === scopeAccountId);

  const scopeLabel =
    scopeAccountId === "ALL"
      ? `All Accounts (${scopedAccounts.length})`
      : scopedAccounts[0]
      ? `[${scopedAccounts[0].type.toUpperCase()}] ${scopedAccounts[0].name}`
      : "Selected Account";

  const startingBalance = scopedAccounts.reduce(
    (sum, acc) => sum + Number(acc.starting_balance ?? 0),
    0
  );

  const filteredTrades = trades.filter((t) => includeSample || !t.is_sample);
  const closedTrades = normalizeClosedTrades(
    filteredTrades as AnalyticsTradeInput[]
  ) as ClosedAnalyticsTrade[];
  const openCount = filteredTrades.length - closedTrades.length;

  const netClosedPnl = closedTrades.reduce((s, t) => s + t.pnl_usd, 0);
  const currentBalance = calculateAccountBalance(startingBalance, closedTrades);

  const stats = summarizeDashboardStats(closedTrades, {
    startingBalance,
    equityStartBalance: startingBalance,
    currentAccountBalance: currentBalance,
    breakevenThresholdUsd,
  });

  const equityCurve = buildEquityCurve(closedTrades, {
    startingBalance,
    timezone,
  });

  const breakdowns = buildDashboardBreakdowns(
    closedTrades,
    breakevenThresholdUsd
  );
  const edge = buildEdgeAnalytics(closedTrades, breakevenThresholdUsd);
  const rrSummary = analyzePlannedVsAchievedRR(closedTrades, timezone);
  const beCost = analyzeBreakevenCost(closedTrades, timezone);
  const heatmap = buildTimeHeatmap(closedTrades, {
    timezone,
    timeSource: "open_time",
    breakevenThresholdUsd,
  });

  const psychClosed = closedTrades as unknown as ClosedPsychologyTrade[];
  const emotionsBefore = analyzeEmotionsBefore(
    psychClosed,
    breakevenThresholdUsd
  );
  const mistakeCosts = analyzeMistakeCosts(
    psychClosed,
    breakevenThresholdUsd
  );
  const afterLosses = analyzeAfterConsecutiveLosses(psychClosed, {
    breakevenThresholdUsd,
  });
  const mentalState = analyzeMentalState(psychClosed, {
    timezone,
    breakevenThresholdUsd,
  });

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const todayStr = getTodayDateKeyInTimezone(timezone);
  const generatedStamp = `${todayStr} (${timezone})`;

  // ==========================================================================
  // PAGE 1: Executive Header, KPI Cards, Equity Curve & Drawdown
  // ==========================================================================
  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, PAGE_W, 30, "F");

  doc.setFillColor(...EMERALD);
  doc.rect(0, 30, PAGE_W, 1.2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...WHITE);
  doc.text("TradeLog Performance Report", MARGIN, 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Scope: ${scopeLabel}  ·  ${closedTrades.length} Closed / ${openCount} Open Trades`,
    MARGIN,
    20.5
  );
  doc.text(`Generated: ${generatedStamp}`, PAGE_W - MARGIN, 20.5, {
    align: "right",
  });

  let y = 39;
  y = drawSectionHeading(
    doc,
    MARGIN,
    y,
    "Executive Performance Summary",
    "Core R-multiple, expectancy, profit factor, and risk metrics over closed trades"
  );

  // 8 KPI Cards (2 rows x 4 cols)
  const cardGap = 3.5;
  const cardW = (CONTENT_W - cardGap * 3) / 4;
  const cardH = 19.5;

  const kpis = [
    {
      label: "Net P&L",
      value: fmtSignedUsd(stats.netPnlUsd),
      sub:
        stats.netPnlPercentOfStarting != null
          ? `${stats.netPnlPercentOfStarting >= 0 ? "+" : ""}${stats.netPnlPercentOfStarting.toFixed(2)}% return`
          : "0% starting",
      accent: stats.netPnlUsd >= 0 ? EMERALD : ROSE,
      valueColor: stats.netPnlUsd > 0 ? EMERALD : stats.netPnlUsd < 0 ? ROSE : SLATE_900,
    },
    {
      label: "Current Balance",
      value: fmtUsd(currentBalance),
      sub: `Start: ${fmtUsd(startingBalance)}`,
      accent: SKY,
      valueColor: SLATE_900,
    },
    {
      label: "Win Rate",
      value: stats.winRatePercent != null ? `${stats.winRatePercent.toFixed(1)}%` : "-",
      sub: `${stats.wins}W · ${stats.losses}L · ${stats.breakevens}BE`,
      accent: (stats.winRatePercent ?? 0) >= 50 ? EMERALD : AMBER,
      valueColor: SLATE_900,
    },
    {
      label: "Profit Factor",
      value: fmtPf(stats.profitFactor),
      sub: `Gross +$${stats.grossProfitUsd.toFixed(0)} / -$${stats.grossLossUsd.toFixed(0)}`,
      accent: (stats.profitFactor ?? 0) >= 1 ? EMERALD : ROSE,
      valueColor: SLATE_900,
    },
    {
      label: "Average R",
      value: fmtSignedR(stats.averageR),
      sub: `Expectancy: ${stats.expectancyUsd != null ? fmtSignedUsd(stats.expectancyUsd) : "-"}`,
      accent: (stats.averageR ?? 0) >= 0 ? EMERALD : ROSE,
      valueColor: (stats.averageR ?? 0) >= 0 ? EMERALD : ROSE,
    },
    {
      label: "Max Drawdown",
      value: `-${fmtUsd(stats.maxDrawdownUsd)}`,
      sub: `${stats.maxDrawdownPercent.toFixed(2)}% peak-to-trough`,
      accent: ROSE,
      valueColor: ROSE,
    },
    {
      label: "Avg Win / Loss",
      value: `${stats.averageWinUsd != null ? fmtUsd(stats.averageWinUsd) : "-"} / ${
        stats.averageLossUsd != null ? fmtUsd(Math.abs(stats.averageLossUsd)) : "-"
      }`,
      sub: `Best ${stats.largestWinUsd != null ? fmtSignedUsd(stats.largestWinUsd) : "-"}`,
      accent: SKY,
      valueColor: SLATE_900,
    },
    {
      label: "Streaks & Total",
      value: `${stats.closedCount} Closed`,
      sub: `Max ${stats.maxWinStreak}W / ${stats.maxLossStreak}L streak`,
      accent: AMBER,
      valueColor: SLATE_900,
    },
  ];

  kpis.forEach((card, idx) => {
    const row = Math.floor(idx / 4);
    const col = idx % 4;
    drawKpiCard(doc, {
      x: MARGIN + col * (cardW + cardGap),
      y: y + row * (cardH + cardGap),
      w: cardW,
      h: cardH,
      ...card,
    });
  });

  y += cardH * 2 + cardGap + 7;

  y = drawSectionHeading(
    doc,
    MARGIN,
    y,
    "Equity Curve & Drawdown",
    `Chronological closed-trade balance growth (Net closed: ${fmtSignedUsd(netClosedPnl)})`
  );
  y = drawEquityAndDrawdownCharts(
    doc,
    MARGIN,
    y,
    CONTENT_W,
    startingBalance,
    equityCurve
  );

  // R:R & Breakeven Discipline Quick Strip on Page 1 bottom
  if (y + 32 <= BOTTOM_SAFE_Y) {
    y = drawSectionHeading(
      doc,
      MARGIN,
      y + 2,
      "Execution Quality & Breakeven Review",
      "Planned vs Realized R-multiple and +100 pip BE protection cost"
    );
    const stripW = (CONTENT_W - cardGap * 3) / 4;
    const stripCards = [
      {
        label: "Avg Planned R:R",
        value: rrSummary.avgPlannedRR != null ? `${rrSummary.avgPlannedRR.toFixed(2)}R` : "-",
        sub: `${rrSummary.count} trades w/ SL+TP`,
        accent: SKY,
        valueColor: SKY,
      },
      {
        label: "Avg Achieved R",
        value: fmtSignedR(rrSummary.avgAchievedR),
        sub:
          rrSummary.capturePercent != null
            ? `${rrSummary.capturePercent.toFixed(1)}% R capture`
            : "No sample",
        accent: (rrSummary.avgAchievedR ?? 0) >= 0 ? EMERALD : ROSE,
        valueColor: (rrSummary.avgAchievedR ?? 0) >= 0 ? EMERALD : ROSE,
      },
      {
        label: "BE Hit Trades",
        value: String(beCost.totalBeHitCount),
        sub: `${beCost.reachedTpCount} later reached TP`,
        accent: AMBER,
        valueColor: SLATE_900,
      },
      {
        label: "BE Left on Table",
        value: beCost.missedPnlUsd != null ? fmtSignedUsd(beCost.missedPnlUsd) : "-",
        sub: beCost.missedR != null ? `${fmtSignedR(beCost.missedR)} est.` : "No missed TP",
        accent: ROSE,
        valueColor: SLATE_900,
      },
    ];
    stripCards.forEach((c, idx) => {
      drawKpiCard(doc, {
        x: MARGIN + idx * (stripW + cardGap),
        y,
        w: stripW,
        h: 18,
        ...c,
      });
    });
  }

  // ==========================================================================
  // PAGE 2: Distribution Diagrams & System Edge Analytics
  // ==========================================================================
  doc.addPage();
  y = 20;

  y = drawSectionHeading(
    doc,
    MARGIN,
    y,
    "Portfolio Composition Diagrams",
    "Trade count distributions across Outcomes, Directions, and Trading Sessions"
  );

  const donutGap = 3.5;
  const donutW = (CONTENT_W - donutGap * 2) / 3;
  const donutH = 40;
  drawDonutChart(doc, {
    x: MARGIN,
    y,
    w: donutW,
    h: donutH,
    title: "Trade Outcomes",
    slices: breakdowns.outcomePie,
  });
  drawDonutChart(doc, {
    x: MARGIN + donutW + donutGap,
    y,
    w: donutW,
    h: donutH,
    title: "Direction Split",
    slices: breakdowns.directionPie,
  });
  drawDonutChart(doc, {
    x: MARGIN + (donutW + donutGap) * 2,
    y,
    w: donutW,
    h: donutH,
    title: "Trading Sessions",
    slices: breakdowns.sessionPie,
  });
  y += donutH + 6;

  // Entry Type Net P&L Diagram
  y = drawHorizontalMetricBars(doc, {
    x: MARGIN,
    y,
    w: CONTENT_W,
    title: "Net P&L by 15M Entry Type ($)",
    subtitle: "Which setup actually generates profit",
    items: breakdowns.pnlByEntryType.map((item) => ({
      label: item.entryType,
      value: item.netPnlUsd,
      formattedValue: fmtSignedUsd(item.netPnlUsd),
      detail: `${item.count}t`,
    })),
    emptyText: "No closed trades categorized by entry type yet.",
  });

  // Setup Edge Table
  y = ensureSpace(doc, y + 2, 50);
  y = drawSectionHeading(
    doc,
    MARGIN,
    y,
    "15M Setup & Context Breakdown",
    "Grouped win rate, Average R, Total R, Profit Factor, and Net P&L"
  );

  const setupAndContextRows = [
    ...groupMetricsRows(edge.byEntryType),
    ...groupMetricsRows(edge.bySession).map((r) => [`Session: ${r[0]}`, ...r.slice(1)]),
    ...groupMetricsRows(edge.byFollowedPlan).map((r) => [r[0], ...r.slice(1)]),
    ...groupMetricsRows(edge.byHtfBias).map((r) => [`4H Bias: ${r[0]}`, ...r.slice(1)]),
    ...groupMetricsRows(edge.byBiasFlip).map((r) => [r[0], ...r.slice(1)]),
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [["Category / Group", "Trades", "Win Rate", "Avg R", "Total R", "PF", "Net P&L"]],
    body: setupAndContextRows.length > 0 ? setupAndContextRows : [["No closed trades", "0", "-", "-", "-", "-", "$0.00"]],
    theme: "striped",
    styles: {
      fontSize: 7.8,
      cellPadding: 2.2,
      textColor: SLATE_700,
      lineColor: SLATE_300,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: SLATE_900,
      textColor: WHITE,
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: SLATE_50 },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 52 },
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right", fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.section === "body" && (data.column.index === 3 || data.column.index === 4 || data.column.index === 6)) {
        const text = String(data.cell.raw ?? "");
        if (text.startsWith("+")) data.cell.styles.textColor = EMERALD;
        else if (text.startsWith("-")) data.cell.styles.textColor = ROSE;
      }
    },
  });

  // ==========================================================================
  // PAGE 3: Day-of-Week Chart & Psychology / Mistake R-Cost Analytics
  // ==========================================================================
  doc.addPage();
  y = 20;

  y = drawSectionHeading(
    doc,
    MARGIN,
    y,
    "Weekly Timing & Psychology Diagnostics",
    "Day-of-week P&L profile, mistake R-costs, pre-trade emotions, and post-loss tilt"
  );

  y = drawWeekdayVerticalBars(doc, MARGIN, y, CONTENT_W, heatmap.byWeekday);

  // Mistake Cost Bar Chart
  y = drawHorizontalMetricBars(doc, {
    x: MARGIN,
    y,
    w: CONTENT_W,
    title: "Mistake Tags Impact (Total R Lost / Gained)",
    subtitle: "Clean vs mistake habits",
    items: mistakeCosts.byMistake.map((m) => ({
      label: m.label,
      value: m.rSampleCount > 0 ? m.totalR : m.netPnlUsd,
      formattedValue:
        m.rSampleCount > 0 ? fmtSignedR(m.totalR) : fmtSignedUsd(m.netPnlUsd),
      detail: `${m.count}t · ${fmtSignedUsd(m.netPnlUsd)}`,
    })),
    emptyText: "Zero mistake tags logged on closed trades in this scope.",
  });

  // Psychology summary table (Clean vs Mistake + After Losses + Pre-Trade Emotions)
  y = ensureSpace(doc, y + 2, 48);
  const psychRows: string[][] = [
    ...groupMetricsRows([mistakeCosts.cleanMetrics, mistakeCosts.mistakeMetrics]),
    ...afterLosses
      .filter((a) => a.count > 0)
      .map((a) => [
        `Tilt: ${a.label}`,
        String(a.count),
        a.winRatePercent != null ? `${a.winRatePercent.toFixed(1)}%` : "-",
        fmtSignedR(a.averageR),
        a.rSampleCount > 0 ? fmtSignedR(a.totalR) : "-",
        a.mistakeRatePercent != null ? `${a.mistakeRatePercent.toFixed(0)}% mist.` : "-",
        fmtSignedUsd(a.netPnlUsd),
      ]),
    ...emotionsBefore
      .slice(0, 6)
      .map((e) => [`Emotion: ${e.label}`, ...groupMetricsRows([e])[0].slice(1)]),
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [["Psychology / Tilt Metric", "Trades", "Win Rate", "Avg R", "Total R", "PF / Mist.", "Net P&L"]],
    body: psychRows.length > 0 ? psychRows : [["No psychology metrics recorded yet", "0", "-", "-", "-", "-", "$0.00"]],
    theme: "striped",
    styles: {
      fontSize: 7.8,
      cellPadding: 2.2,
      textColor: SLATE_700,
      lineColor: SLATE_300,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: SLATE_900,
      textColor: WHITE,
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: SLATE_50 },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 56 },
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right", fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.section === "body" && (data.column.index === 3 || data.column.index === 4 || data.column.index === 6)) {
        const text = String(data.cell.raw ?? "");
        if (text.startsWith("+")) data.cell.styles.textColor = EMERALD;
        else if (text.startsWith("-")) data.cell.styles.textColor = ROSE;
      }
    },
  });

  y = getLastTableBottomY(doc) + 5;
  if (mentalState.avgMentalState != null && y + 18 <= BOTTOM_SAFE_Y) {
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_300);
    doc.roundedRect(MARGIN, y, CONTENT_W, 13, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text("Mental State Summary (1 = Calm/Focused -> 5 = Anxious/Impatient):", MARGIN + 4, y + 5.2);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...SLATE_700);
    doc.text(
      `Average Score: ${mentalState.avgMentalState.toFixed(2)} / 5   |   Calm (1-2) Win Rate: ${
        mentalState.calmWinRatePercent != null ? `${mentalState.calmWinRatePercent.toFixed(1)}%` : "-"
      }   |   Stressed (4-5) Win Rate: ${
        mentalState.stressedWinRatePercent != null ? `${mentalState.stressedWinRatePercent.toFixed(1)}%` : "-"
      }`,
      MARGIN + 4,
      y + 10
    );
  }

  // ==========================================================================
  // PAGE 4+: Complete Trade Ledger Table
  // ==========================================================================
  doc.addPage();
  y = 20;
  y = drawSectionHeading(
    doc,
    MARGIN,
    y,
    `Complete Trade Ledger (${filteredTrades.length} Trade${filteredTrades.length === 1 ? "" : "s"})`,
    "Chronological execution log with setup context, risk, R-multiple, and notes"
  );

  const accountNameById = new Map<string, string>(
    accounts.map((a) => [a.id, a.name])
  );

  const ledgerRows = filteredTrades.map((t, i) => {
    const setupBits = [
      t.entry_type ?? "Untagged",
      t.session ?? "-",
      t.htf_bias ? t.htf_bias.slice(0, 4).toUpperCase() : "-",
    ].join(" / ");

    const tagNotes = [
      t.mistake_tags.length > 0 ? `Mistakes: ${t.mistake_tags.join(", ")}` : "",
      t.emotion_tags_before.length > 0
        ? `Before: ${t.emotion_tags_before.join(", ")}`
        : "",
      t.lesson_learned ? `Lesson: ${t.lesson_learned}` : "",
      t.notes ? t.notes : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const dateLabel = fmtDateShort(t.close_time ?? t.open_time, timezone);
    const accLabel =
      scopeAccountId === "ALL"
        ? `\n${accountNameById.get(t.account_id) ?? ""}`
        : "";

    return [
      String(i + 1),
      `${dateLabel}${accLabel}`,
      `${t.symbol}\n${Number(t.lot_size).toFixed(2)} lots`,
      t.direction.toUpperCase(),
      setupBits,
      t.risk_usd != null ? fmtUsd(Number(t.risk_usd)) : "-",
      t.r_multiple != null ? fmtSignedR(t.r_multiple) : "OPEN",
      t.pnl_usd != null ? fmtSignedUsd(t.pnl_usd) : "OPEN",
      t.followed_plan ? "Yes" : "No",
      tagNotes || "-",
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [["#", "Date", "Symbol", "Dir", "Setup / Sess / 4H", "Risk", "R", "Net P&L", "Plan", "Tags & Notes"]],
    body: ledgerRows,
    theme: "striped",
    styles: {
      fontSize: 6.8,
      cellPadding: 1.8,
      textColor: SLATE_700,
      lineColor: SLATE_300,
      lineWidth: 0.15,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: SLATE_900,
      textColor: WHITE,
      fontStyle: "bold",
      fontSize: 7,
    },
    alternateRowStyles: { fillColor: SLATE_50 },
    columnStyles: {
      0: { cellWidth: 7, halign: "center" },
      1: { cellWidth: 21 },
      2: { cellWidth: 18, fontStyle: "bold" },
      3: { cellWidth: 10, halign: "center", fontStyle: "bold" },
      4: { cellWidth: 29 },
      5: { cellWidth: 14, halign: "right" },
      6: { cellWidth: 13, halign: "right", fontStyle: "bold" },
      7: { cellWidth: 16, halign: "right", fontStyle: "bold" },
      8: { cellWidth: 10, halign: "center" },
      9: { cellWidth: "auto" },
    },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      const val = String(data.cell.raw ?? "");
      if (data.column.index === 3) {
        data.cell.styles.textColor = val === "BUY" ? EMERALD : ROSE;
      } else if (data.column.index === 6 || data.column.index === 7) {
        if (val.startsWith("+")) data.cell.styles.textColor = EMERALD;
        else if (val.startsWith("-")) data.cell.styles.textColor = ROSE;
        else if (val === "OPEN") data.cell.styles.textColor = SKY;
      } else if (data.column.index === 8) {
        data.cell.styles.textColor = val === "Yes" ? EMERALD : ROSE;
      }
    },
  });

  // Final pass: watermark + footer on every page
  applyWatermarkAndChromeToAllPages(doc, {
    watermarkText,
    scopeLabel,
    generatedAtLabel: generatedStamp,
  });

  const filename = `tradelog-report-${todayStr}.pdf`;
  const bytes = new Uint8Array(doc.output("arraybuffer"));
  if (download) {
    doc.save(filename);
  }

  return {
    filename,
    tradeCount: filteredTrades.length,
    closedCount: closedTrades.length,
    pageCount: doc.getNumberOfPages(),
    bytes,
  };
}
