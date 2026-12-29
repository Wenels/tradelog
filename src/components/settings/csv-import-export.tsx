"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
} from "lucide-react";
import type { AccountRow, PipSizeMap, TradeRow } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  autoDetectExnessMapping,
  buildCsvImportCandidates,
  DEFAULT_BREAKEVEN_USD,
  parseCsvText,
  type CsvColumnMapping,
  type CsvImportCandidate,
  type ParsedCsvTable,
} from "@/lib/trading/calculations";
import {
  DEFAULT_PDF_WATERMARK,
  generateTradingReportPdf,
} from "@/lib/export/pdf-report";
import { CollapsibleSection } from "@/components/ui/collapsible-section";

type CsvImportExportProps = {
  userId: string;
  accounts: AccountRow[];
  activeAccountId: string | null;
  pipSizeMap: PipSizeMap;
  userTimezone: string;
  breakevenThresholdUsd?: number;
};

const MAPPING_FIELDS: Array<{
  key: keyof CsvColumnMapping;
  label: string;
  required?: boolean;
}> = [
  { key: "symbol", label: "Symbol", required: true },
  { key: "direction", label: "Type / Direction", required: true },
  { key: "lot_size", label: "Volume / Lots", required: true },
  { key: "open_time", label: "Open Time", required: true },
  { key: "entry_price", label: "Entry / Open Price", required: true },
  { key: "close_time", label: "Close Time" },
  { key: "exit_price", label: "Exit / Close Price" },
  { key: "stop_loss", label: "Stop Loss (S/L)" },
  { key: "take_profit", label: "Take Profit (T/P)" },
  { key: "profit", label: "Profit ($)" },
  { key: "commission", label: "Commission ($)" },
  { key: "swap", label: "Swap ($)" },
  { key: "ticket", label: "Ticket / Deal ID" },
  { key: "notes", label: "Comment / Notes" },
];

export function CsvImportExport({
  userId,
  accounts,
  activeAccountId,
  pipSizeMap,
  userTimezone,
  breakevenThresholdUsd = DEFAULT_BREAKEVEN_USD,
}: CsvImportExportProps) {
  const router = useRouter();

  // PDF Export state
  const [exportScope, setExportScope] = useState<string>(
    activeAccountId ?? "ALL"
  );
  const [exportIncludeSample, setExportIncludeSample] = useState(false);
  const [watermarkText, setWatermarkText] = useState(DEFAULT_PDF_WATERMARK);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Import state
  const [targetAccountId, setTargetAccountId] = useState<string>(
    activeAccountId ?? accounts.find((a) => !a.is_archived)?.id ?? accounts[0]?.id ?? ""
  );
  const [csvTimezone, setCsvTimezone] = useState<string>("UTC");
  const [stripSuffix, setStripSuffix] = useState<boolean>(true);
  const [fileName, setFileName] = useState<string>("");
  const [table, setTable] = useState<ParsedCsvTable | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [existingHashes, setExistingHashes] = useState<Set<string>>(new Set());
  const [candidates, setCandidates] = useState<CsvImportCandidate[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  // Load existing import_hashes for the selected target account to detect duplicates upfront
  useEffect(() => {
    if (!targetAccountId) return;
    let cancelled = false;
    const supabase = createClient();
    supabase
      .from("trades")
      .select("import_hash")
      .eq("account_id", targetAccountId)
      .not("import_hash", "is", null)
      .then(({ data }) => {
        if (cancelled) return;
        const set = new Set<string>();
        for (const r of data ?? []) {
          if (r.import_hash) set.add(r.import_hash);
        }
        setExistingHashes(set);
      });
    return () => {
      cancelled = true;
    };
  }, [targetAccountId]);

  // Recompute import preview whenever table, mapping, options, or target account changes
  useEffect(() => {
    if (!table || !mapping || !targetAccountId) return;
    let cancelled = false;
    buildCsvImportCandidates({
      table,
      mapping,
      userId,
      accountId: targetAccountId,
      pipSizeMap,
      csvTimezone,
      stripExnessSuffix: stripSuffix,
    }).then((res) => {
      if (cancelled) return;
      setCandidates(res);
    });
    return () => {
      cancelled = true;
    };
  }, [table, mapping, targetAccountId, userId, pipSizeMap, csvTimezone, stripSuffix]);

  const evaluated = useMemo(() => {
    const seenInFile = new Set<string>();
    let readyCount = 0;
    let duplicateCount = 0;
    let skippedCount = 0;
    const rows: Array<
      CsvImportCandidate & { finalStatus: "ready" | "duplicate" | "skipped" }
    > = [];

    for (const c of candidates) {
      if (c.status === "skipped" || !c.importHash || !c.trade) {
        skippedCount += 1;
        rows.push({ ...c, finalStatus: "skipped" });
        continue;
      }
      if (existingHashes.has(c.importHash) || seenInFile.has(c.importHash)) {
        duplicateCount += 1;
        rows.push({ ...c, finalStatus: "duplicate" });
        continue;
      }
      seenInFile.add(c.importHash);
      readyCount += 1;
      rows.push({ ...c, finalStatus: "ready" });
    }

    return { rows, readyCount, duplicateCount, skippedCount };
  }, [candidates, existingHashes]);

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setImportError("This CSV file appears empty or has no data rows.");
        setTable(null);
        setMapping(null);
        setCandidates([]);
        return;
      }
      setTable(parsed);
      setMapping(autoDetectExnessMapping(parsed.headers));
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Could not read CSV file."
      );
    }
  }

  async function handleImport() {
    if (!targetAccountId) {
      setImportError("Select a target trading account first.");
      return;
    }
    const toInsert = evaluated.rows
      .filter((r) => r.finalStatus === "ready" && r.trade)
      .map((r) => r.trade!);

    if (toInsert.length === 0) {
      setImportError("No new non-duplicate trades to import.");
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const supabase = createClient();
      let insertedCount = 0;

      // Batch in chunks of 100
      for (let i = 0; i < toInsert.length; i += 100) {
        const chunk = toInsert.slice(i, i + 100);
        const { error } = await supabase.from("trades").insert(chunk);
        if (error) {
          // If unique import_hash conflict (23505) happens, insert row-by-row ignoring duplicates
          if (error.code === "23505") {
            for (const row of chunk) {
              const singleRes = await supabase.from("trades").insert(row);
              if (!singleRes.error) {
                insertedCount += 1;
              } else if (singleRes.error.code !== "23505") {
                throw new Error(singleRes.error.message);
              }
            }
          } else {
            throw new Error(error.message);
          }
        } else {
          insertedCount += chunk.length;
        }
      }

      const nextHashes = new Set(existingHashes);
      for (const t of toInsert) {
        if (t.import_hash) nextHashes.add(t.import_hash);
      }
      setExistingHashes(nextHashes);
      setImportSuccess(
        `Imported ${insertedCount} trade${insertedCount === 1 ? "" : "s"} (skipped ${evaluated.duplicateCount} duplicate${evaluated.duplicateCount === 1 ? "" : "s"} and ${evaluated.skippedCount} non-trade row${evaluated.skippedCount === 1 ? "" : "s"}). Imported trades are marked Untagged until you add Session, 4H Bias, and Entry Type.`
      );
      router.refresh();
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "CSV import failed."
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleExportPdfReport() {
    setExporting(true);
    setExportError(null);
    setExportMessage(null);
    try {
      const supabase = createClient();
      let query = supabase
        .from("trades")
        .select("*")
        .order("open_time", { ascending: true });

      if (exportScope !== "ALL") {
        query = query.eq("account_id", exportScope);
      }
      if (!exportIncludeSample) {
        query = query.eq("is_sample", false);
      }

      const { data, error } = await query;
      if (error) {
        setExportError(error.message);
        return;
      }

      const trades = (data ?? []) as TradeRow[];
      if (trades.length === 0) {
        setExportError("No trades found matching your export scope.");
        return;
      }

      const result = generateTradingReportPdf({
        trades,
        accounts,
        scopeAccountId: exportScope,
        timezone: userTimezone,
        breakevenThresholdUsd,
        includeSample: exportIncludeSample,
        watermarkText,
      });

      setExportMessage(
        `Downloaded ${result.filename} (${result.closedCount} closed / ${result.tradeCount} total trades) with KPI cards, graphs, analytics diagrams, tables, and watermark "${watermarkText.trim() || DEFAULT_PDF_WATERMARK}".`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to generate PDF report."
      );
    } finally {
      setExporting(false);
    }
  }

  const requiredMapped =
    mapping != null &&
    Boolean(
      mapping.symbol &&
        mapping.direction &&
        mapping.lot_size &&
        mapping.open_time &&
        mapping.entry_price
    );

  return (
    <div id="csv-tools" className="space-y-6">
      {/* Visual PDF Performance Report Export */}
      <CollapsibleSection
        title="PDF Performance Report Export"
        subtitle="Download a structured visual PDF report with KPI cards, equity & drawdown graphs, setup/session donuts, psychology R-cost bars, trade ledger table, and watermark"
        icon={<FileText className="h-4 w-4 text-emerald-400" />}
        storageKey="tradelog:settings:csv-export"
        defaultOpen
        contentClassName="border-t border-zinc-800/70 p-5 space-y-4"
        headerActions={
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportPdfReport()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            {exporting ? "Building PDF..." : "Download PDF Report"}
          </button>
        }
      >

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="export-scope"
              className="mb-1 block text-[11px] uppercase tracking-wider text-zinc-500"
            >
              Scope
            </label>
            <select
              id="export-scope"
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="ALL">All Accounts</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  [{acc.type.toUpperCase()}] {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="export-watermark"
              className="mb-1 block text-[11px] uppercase tracking-wider text-zinc-500"
            >
              PDF Watermark
            </label>
            <input
              id="export-watermark"
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              placeholder={DEFAULT_PDF_WATERMARK}
              className="w-56 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 select-none">
            <input
              type="checkbox"
              checked={exportIncludeSample}
              onChange={(e) => setExportIncludeSample(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            Include sample trades
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
          {[
            "8 KPI Summary Cards",
            "Equity Curve & Drawdown Chart",
            "Outcome / Direction / Session Donuts",
            "Setup & Day-of-Week Bar Graphs",
            "Psychology & Mistake R-Costs",
            "Full Color-Coded Trade Ledger",
          ].map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-0.5"
            >
              {tag}
            </span>
          ))}
        </div>

        {exportError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            {exportError}
          </div>
        )}
        {exportMessage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {exportMessage}
          </div>
        )}
      </CollapsibleSection>

      {/* Exness CSV Import */}
      <CollapsibleSection
        title="Exness CSV Trade History Import"
        subtitle="Upload your Exness / MT4 / MT5 CSV export, verify column mapping, and prevent duplicate imports"
        icon={<FileSpreadsheet className="h-4 w-4 text-sky-400" />}
        storageKey="tradelog:settings:csv-import"
        defaultOpen
        contentClassName="border-t border-zinc-800/70 p-5 space-y-4"
      >

        {accounts.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Create a Demo or Live account on{" "}
            <Link href="/accounts" className="text-emerald-400 underline">
              Accounts
            </Link>{" "}
            before importing trades.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="import-account"
                  className="mb-1 block text-xs text-zinc-400"
                >
                  Target Account *
                </label>
                <select
                  id="import-account"
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      [{acc.type.toUpperCase()}] {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="import-csv-tz"
                  className="mb-1 block text-xs text-zinc-400"
                >
                  CSV Timestamp Timezone
                </label>
                <select
                  id="import-csv-tz"
                  value={csvTimezone}
                  onChange={(e) => setCsvTimezone(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="UTC">UTC (Exness default)</option>
                  {userTimezone !== "UTC" && (
                    <option value={userTimezone}>{userTimezone} (Your local)</option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="import-csv-file"
                  className="mb-1 block text-xs text-zinc-400"
                >
                  Exness CSV File
                </label>
                <label
                  htmlFor="import-csv-file"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 transition hover:border-sky-400 hover:text-sky-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span className="truncate">
                    {fileName || "Choose .csv file..."}
                  </span>
                </label>
                <input
                  id="import-csv-file"
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv"
                  className="sr-only"
                  onChange={(e) =>
                    void handleFileSelect(e.target.files?.[0] ?? null)
                  }
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300 select-none">
              <input
                type="checkbox"
                checked={stripSuffix}
                onChange={(e) => setStripSuffix(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
              Strip Exness account suffix (e.g. XAUUSDm → XAUUSD) so pip size matches automatically
            </label>

            {importError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                {importError}
              </div>
            )}

            {importSuccess && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {importSuccess}
                </span>
                <Link
                  href="/trades"
                  className="font-semibold text-emerald-200 underline hover:text-white"
                >
                  Tag Imported Trades →
                </Link>
              </div>
            )}

            {table && mapping && (
              <div className="space-y-4 border-t border-zinc-800 pt-4">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Column Mapping ({table.rows.length} rows detected)
                  </h3>
                  <div className="mt-2 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {MAPPING_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label className="mb-1 block text-[11px] text-zinc-400">
                          {field.label}
                          {field.required ? " *" : ""}
                        </label>
                        <select
                          value={mapping[field.key]}
                          onChange={(e) =>
                            setMapping((prev) =>
                              prev
                                ? { ...prev, [field.key]: e.target.value }
                                : prev
                            )
                          }
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                        >
                          <option value="">(Not mapped)</option>
                          {table.headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview summary */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
                  <div className="flex flex-wrap gap-4 font-mono">
                    <span className="text-emerald-400">
                      Ready: {evaluated.readyCount}
                    </span>
                    <span className="text-amber-300">
                      Duplicates skipped: {evaluated.duplicateCount}
                    </span>
                    <span className="text-zinc-400">
                      Non-trade/invalid: {evaluated.skippedCount}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={
                      importing ||
                      !requiredMapped ||
                      evaluated.readyCount === 0
                    }
                    onClick={() => void handleImport()}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    {importing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Import {evaluated.readyCount} Trade
                    {evaluated.readyCount === 1 ? "" : "s"}
                  </button>
                </div>

                {/* Preview first 10 rows */}
                {evaluated.rows.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-zinc-800">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-zinc-950 text-zinc-500">
                          <th className="px-3 py-2 text-left font-medium">Row</th>
                          <th className="px-3 py-2 text-left font-medium">Status</th>
                          <th className="px-3 py-2 text-left font-medium">Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {evaluated.rows.slice(0, 10).map((r) => (
                          <tr
                            key={r.rowNumber}
                            className="border-b border-zinc-800/60 last:border-0"
                          >
                            <td className="px-3 py-2 font-mono text-zinc-400">
                              #{r.rowNumber}
                            </td>
                            <td className="px-3 py-2">
                              {r.finalStatus === "ready" ? (
                                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  Ready
                                </span>
                              ) : r.finalStatus === "duplicate" ? (
                                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Duplicate
                                </span>
                              ) : (
                                <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                                  Skipped
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono text-zinc-300">
                              {r.rawSummary}
                              {r.skipReason ? ` — ${r.skipReason}` : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {evaluated.rows.length > 10 && (
                      <p className="border-t border-zinc-800 bg-zinc-950/60 px-3 py-1.5 text-[11px] text-zinc-500">
                        Showing first 10 of {evaluated.rows.length} rows.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CollapsibleSection>
    </div>
  );
}
