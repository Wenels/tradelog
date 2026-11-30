"use client";

/**
 * ScreenshotGallery
 *
 * Fetches signed URLs for all trade_screenshots rows of a trade,
 * renders thumbnails grouped by label, and opens a full-size lightbox
 * with prev/next navigation and zoom toggle.
 *
 * Re-fetches whenever `refreshKey` changes (parent bumps it after upload).
 */

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BUCKET, SCREENSHOT_LABELS } from "@/lib/screenshots/storage";
import type { ScreenshotLabel } from "@/lib/screenshots/storage";

type ScreenshotRow = {
  id: string;
  storage_path: string;
  label: ScreenshotLabel | null;
  caption: string | null;
  created_at: string | null;
  file_size_bytes: number | null;
};

type SignedItem = ScreenshotRow & { signedUrl: string };

type ScreenshotGalleryProps = {
  tradeId: string;
  refreshKey?: number; // bump to trigger re-fetch
  onDeleted?: () => void;
};

/** Fetch signed URLs for all screenshots of a trade. */
async function fetchSignedItems(tradeId: string): Promise<SignedItem[]> {
  const supabase = createClient();

  const { data: rows, error } = await supabase
    .from("trade_screenshots")
    .select("id, storage_path, label, caption, created_at, file_size_bytes")
    .eq("trade_id", tradeId)
    .order("created_at", { ascending: true });

  if (error || !rows || rows.length === 0) return [];

  // Batch sign
  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      rows.map((r) => r.storage_path),
      3600
    );

  return rows.map((row, i) => ({
    ...row,
    label: row.label as ScreenshotLabel | null,
    signedUrl: signed?.[i]?.signedUrl ?? "",
  }));
}

/** Format bytes to KB/MB string. */
function fmtBytes(b: number | null): string {
  if (b == null) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function ScreenshotGallery({
  tradeId,
  refreshKey = 0,
  onDeleted,
}: ScreenshotGalleryProps) {
  const [items, setItems] = useState<SignedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSignedItems(tradeId).then((result) => {
      if (cancelled) return;
      setItems(result);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [tradeId, refreshKey]);

  /* ── keyboard navigation in lightbox ── */
  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKey(e: KeyboardEvent) {
      if (lightboxIndex === null) return;
      if (e.key === "Escape") { setLightboxIndex(null); setZoomed(false); }
      if (e.key === "ArrowRight") setLightboxIndex((i) => i === null ? null : Math.min(i + 1, items.length - 1));
      if (e.key === "ArrowLeft") setLightboxIndex((i) => i === null ? null : Math.max(i - 1, 0));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex, items.length]);

  async function deleteScreenshot(item: SignedItem) {
    if (!window.confirm("Delete this screenshot permanently?")) return;
    setDeleting(item.id);
    const supabase = createClient();
    // 1. Remove file from storage first
    const { error: storageErr } = await supabase.storage
      .from(BUCKET)
      .remove([item.storage_path]);
    if (storageErr) {
      setDeleting(null);
      window.alert(`Failed to delete file from storage: ${storageErr.message}`);
      return;
    }
    // 2. Delete DB row
    const { error: dbErr } = await supabase
      .from("trade_screenshots")
      .delete()
      .eq("id", item.id);
    if (dbErr) {
      setDeleting(null);
      window.alert(`Failed to delete screenshot record: ${dbErr.message}`);
      return;
    }
    // Close lightbox if it was showing this item
    setLightboxIndex(null);
    setDeleting(null);
    const result = await fetchSignedItems(tradeId);
    setItems(result);
    onDeleted?.();
  }

  /* ── group items by label for display ── */
  const groups = SCREENSHOT_LABELS.map((lbl) => ({
    label: lbl,
    items: items.filter((it) => it.label === lbl),
  })).filter((g) => g.items.length > 0);

  // Untagged (label not in known labels or null)
  const untagged = items.filter(
    (it) => !it.label || !(SCREENSHOT_LABELS as string[]).includes(it.label)
  );
  if (untagged.length > 0) groups.push({ label: "Other" as ScreenshotLabel, items: untagged });

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading screenshots…</span>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="py-4 text-sm text-zinc-500">
        No screenshots yet. Use the uploader below to add chart images.
      </p>
    );
  }

  const lightboxItem = lightboxIndex !== null ? items[lightboxIndex] : null;
  // Narrowed index for use inside the lightbox JSX
  const lbIdx = lightboxIndex ?? 0;

  return (
    <>
      {/* Gallery grid grouped by label */}
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              {group.label}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {group.items.map((item) => {
                const idx = items.indexOf(item);
                return (
                  <div key={item.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => { setLightboxIndex(idx); setZoomed(false); }}
                      className="block w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition hover:border-zinc-600"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.signedUrl}
                        alt={item.caption ?? item.label ?? "screenshot"}
                        className="aspect-video w-full object-cover"
                        loading="lazy"
                      />
                      {item.caption && (
                        <p className="truncate px-2 py-1 text-left text-xs text-zinc-400">
                          {item.caption}
                        </p>
                      )}
                    </button>

                    {/* Delete button on hover */}
                    <button
                      type="button"
                      disabled={deleting === item.id}
                      onClick={() => deleteScreenshot(item)}
                      className="absolute right-1.5 top-1.5 hidden rounded-lg bg-zinc-900/80 p-1 text-zinc-400 hover:text-rose-400 group-hover:block disabled:opacity-50"
                      aria-label="Delete screenshot"
                    >
                      {deleting === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {/* File size badge */}
                    {item.file_size_bytes != null && (
                      <span className="absolute bottom-6 right-1.5 hidden rounded bg-zinc-900/80 px-1 py-0.5 text-[10px] text-zinc-500 group-hover:block">
                        {fmtBytes(item.file_size_bytes)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) { setLightboxIndex(null); setZoomed(false); }
          }}
        >
          {/* Toolbar */}
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="rounded-lg bg-zinc-800/80 p-2 text-zinc-300 hover:text-zinc-100"
              aria-label={zoomed ? "Zoom out" : "Zoom in"}
            >
              {zoomed ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              disabled={deleting === lightboxItem.id}
              onClick={() => deleteScreenshot(lightboxItem)}
              className="rounded-lg bg-zinc-800/80 p-2 text-zinc-300 hover:text-rose-400 disabled:opacity-50"
              aria-label="Delete screenshot"
            >
              {deleting === lightboxItem.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => { setLightboxIndex(null); setZoomed(false); }}
              className="rounded-lg bg-zinc-800/80 p-2 text-zinc-300 hover:text-zinc-100"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Prev button */}
          {lbIdx > 0 && (
            <button
              type="button"
              onClick={() => { setLightboxIndex((i) => Math.max(0, (i ?? 1) - 1)); setZoomed(false); }}
              className="absolute left-4 top-1/2 -translate-y-1/2 rounded-xl bg-zinc-800/80 p-2 text-zinc-300 hover:text-zinc-100"
              aria-label="Previous"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          {/* Image */}
          <div
            className={`flex max-h-[90vh] items-center justify-center overflow-auto ${
              zoomed ? "cursor-zoom-out" : "cursor-zoom-in"
            }`}
            onClick={() => setZoomed((z) => !z)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={lightboxItem.signedUrl}
              alt={lightboxItem.caption ?? lightboxItem.label ?? "screenshot"}
              className={`rounded-xl object-contain transition-all ${
                zoomed ? "max-h-none max-w-none" : "max-h-[80vh] max-w-[90vw]"
              }`}
            />
          </div>

          {/* Next button */}
          {lbIdx < items.length - 1 && (
            <button
              type="button"
              onClick={() => { setLightboxIndex((i) => Math.min(items.length - 1, (i ?? 0) + 1)); setZoomed(false); }}
              className="absolute right-4 top-1/2 -translate-y-1/2 rounded-xl bg-zinc-800/80 p-2 text-zinc-300 hover:text-zinc-100"
              aria-label="Next"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}

          {/* Caption + counter */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center">
            <p className="text-xs text-zinc-400">
              {lbIdx + 1} / {items.length}
              {lightboxItem.label && (
                <span className="ml-2 rounded-full border border-zinc-700 px-2 py-0.5 text-[10px]">
                  {lightboxItem.label}
                </span>
              )}
            </p>
            {lightboxItem.caption && (
              <p className="mt-1 text-sm text-zinc-200">{lightboxItem.caption}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
