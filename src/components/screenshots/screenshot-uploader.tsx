"use client";

/**
 * ScreenshotUploader
 *
 * Handles three upload methods:
 *   1. Click to pick files from OS
 *   2. Drag-and-drop onto the drop zone
 *   3. Paste from clipboard (Ctrl/Cmd + V) anywhere on the page
 *
 * Client-side compression:
 *   - Reject originals >5 MB before compression.
 *   - Resize to max 1600 px on the longest side.
 *   - Encode as WebP at quality 0.8.
 *
 * After compression → uploads to Supabase storage at
 *   {user_id}/{trade_id}/{timestamp}-{filename}.webp
 * then inserts a row into trade_screenshots.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Camera, Loader2, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  BUCKET,
  MAX_DIMENSION,
  MAX_RAW_BYTES,
  SCREENSHOT_LABELS,
  WEBP_QUALITY,
  screenshotPath,
} from "@/lib/screenshots/storage";
import type { ScreenshotLabel } from "@/lib/screenshots/storage";

type UploadItem = {
  id: string; // local temp id
  file: File;
  label: ScreenshotLabel;
  caption: string;
  status: "pending" | "compressing" | "uploading" | "done" | "error";
  errorMsg?: string;
  previewUrl?: string;
};

type ScreenshotUploaderProps = {
  tradeId: string;
  userId: string;
  onUploaded?: () => void; // signal parent to refresh gallery
};

/** Compress a File to WebP via canvas. */
async function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(src);
      const scale = Math.min(
        1,
        MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight)
      );
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas not available"));
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Canvas toBlob failed"));
          resolve(blob);
        },
        "image/webp",
        WEBP_QUALITY
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(new Error("Failed to load image for compression"));
    };
    img.src = src;
  });
}

function uid(): string {
  return Math.random().toString(36).slice(2);
}

export function ScreenshotUploader({
  tradeId,
  userId,
  onUploaded,
}: ScreenshotUploaderProps) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* ── helpers ── */

  function addFiles(files: FileList | File[]) {
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (arr.length === 0) return;
    setItems((prev) => [
      ...prev,
      ...arr.map((file) => ({
        id: uid(),
        file,
        label: "Entry" as ScreenshotLabel,
        caption: "",
        status: "pending" as const,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
  }

  /* ── clipboard paste ── */
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (!e.clipboardData) return;
      const imageFiles = Array.from(e.clipboardData.files).filter((f) =>
        f.type.startsWith("image/")
      );
      if (imageFiles.length > 0) {
        addFiles(imageFiles);
        return;
      }
      // clipboard items can carry images without files (e.g. screenshot from OS)
      const items = Array.from(e.clipboardData.items).filter(
        (i) => i.kind === "file" && i.type.startsWith("image/")
      );
      const resolved = items
        .map((i) => i.getAsFile())
        .filter((f): f is File => f !== null);
      if (resolved.length > 0) addFiles(resolved);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  /* ── drag & drop ── */
  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const onDragLeave = useCallback(() => setDragging(false), []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }, []);

  /* ── update an item field ── */
  function updateItem(id: string, patch: Partial<UploadItem>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const item = prev.find((it) => it.id === id);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((it) => it.id !== id);
    });
  }

  /* ── upload a single item ── */
  async function uploadItem(item: UploadItem) {
    const supabase = createClient();

    // size check before compression
    if (item.file.size > MAX_RAW_BYTES) {
      updateItem(item.id, {
        status: "error",
        errorMsg: `File too large (${(item.file.size / 1024 / 1024).toFixed(1)} MB). Max 5 MB.`,
      });
      return;
    }

    updateItem(item.id, { status: "compressing" });
    let blob: Blob;
    try {
      blob = await compressImage(item.file);
    } catch (err) {
      updateItem(item.id, {
        status: "error",
        errorMsg: err instanceof Error ? err.message : "Compression failed",
      });
      return;
    }

    updateItem(item.id, { status: "uploading" });
    const rawBase = item.file.name.replace(/\.[^.]+$/, "") || "screenshot";
    const safeBase = rawBase.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
    const filename = `${Date.now()}-${safeBase}.webp`;
    const path = screenshotPath(userId, tradeId, filename);

    const { error: storageErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { contentType: "image/webp", upsert: false });

    if (storageErr) {
      updateItem(item.id, { status: "error", errorMsg: storageErr.message });
      return;
    }

    const { error: dbErr } = await supabase.from("trade_screenshots").insert({
      trade_id: tradeId,
      user_id: userId,
      storage_path: path,
      label: item.label,
      caption: item.caption || null,
      file_size_bytes: blob.size,
    });

    if (dbErr) {
      // Roll back uploaded storage object so we don't orphan files in the 1 GB bucket
      await supabase.storage.from(BUCKET).remove([path]);
      updateItem(item.id, { status: "error", errorMsg: dbErr.message });
      return;
    }

    updateItem(item.id, { status: "done" });
    onUploaded?.();
  }

  async function uploadAll() {
    const pending = items.filter((it) => it.status === "pending");
    // sequential to avoid hammering storage
    for (const item of pending) {
      await uploadItem(item);
    }
  }

  const hasPending = items.some((it) => it.status === "pending");
  const isBusy = items.some(
    (it) => it.status === "compressing" || it.status === "uploading"
  );

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 transition ${
          dragging
            ? "border-emerald-500 bg-emerald-500/5"
            : "border-zinc-700 bg-zinc-900/50 hover:border-zinc-500 hover:bg-zinc-900"
        }`}
      >
        <Camera className="h-8 w-8 text-zinc-500" />
        <p className="text-sm text-zinc-400">
          Click, drag &amp; drop, or{" "}
          <span className="font-medium text-zinc-200">paste (Ctrl+V)</span>
        </p>
        <p className="text-xs text-zinc-600">PNG, JPEG, WebP · max 5 MB per image</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => e.target.files && addFiles(e.target.files)}
        />
      </div>

      {/* Queue */}
      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3"
            >
              {/* Preview thumbnail */}
              {item.previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.previewUrl}
                  alt="preview"
                  className="h-16 w-24 shrink-0 rounded-lg object-cover"
                />
              )}

              <div className="flex flex-1 flex-col gap-2">
                {/* Label selector */}
                <div className="flex flex-wrap items-center gap-2">
                  {SCREENSHOT_LABELS.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      disabled={item.status !== "pending"}
                      onClick={() => updateItem(item.id, { label: lbl })}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                        item.label === lbl
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                      } disabled:opacity-50`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {/* Caption */}
                <input
                  type="text"
                  placeholder="Caption (optional)"
                  value={item.caption}
                  disabled={item.status !== "pending"}
                  onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                  className="rounded-lg border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
                />

                {/* Status line */}
                <div className="flex items-center gap-2">
                  {item.status === "pending" && (
                    <span className="text-xs text-zinc-500">Ready to upload</span>
                  )}
                  {item.status === "compressing" && (
                    <span className="flex items-center gap-1 text-xs text-sky-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> Compressing…
                    </span>
                  )}
                  {item.status === "uploading" && (
                    <span className="flex items-center gap-1 text-xs text-emerald-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> Uploading…
                    </span>
                  )}
                  {item.status === "done" && (
                    <span className="text-xs text-emerald-400">✓ Uploaded</span>
                  )}
                  {item.status === "error" && (
                    <span className="text-xs text-rose-400">{item.errorMsg}</span>
                  )}
                </div>
              </div>

              {/* Remove button */}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => removeItem(item.id)}
                className="self-start rounded-lg p-1 text-zinc-500 hover:text-rose-400 disabled:opacity-30"
                aria-label="Remove"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}

          {/* Upload button */}
          {hasPending && (
            <button
              type="button"
              disabled={isBusy}
              onClick={uploadAll}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload {items.filter((it) => it.status === "pending").length} screenshot
              {items.filter((it) => it.status === "pending").length !== 1 ? "s" : ""}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
