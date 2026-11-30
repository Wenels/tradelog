/**
 * screenshot storage helpers
 *
 * Bucket:  trade-screenshots  (private)
 * Path:    {user_id}/{trade_id}/{filename}
 *
 * All file operations live here so the rest of the app never hard-codes bucket
 * names or path shapes.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export const BUCKET = "trade-screenshots";

/** Maximum raw file size accepted before compression (bytes). */
export const MAX_RAW_BYTES = 5 * 1024 * 1024; // 5 MB

/** Maximum width/height we resize to on the client. */
export const MAX_DIMENSION = 1600;

/** WebP quality (0-1) used by the browser canvas compressor. */
export const WEBP_QUALITY = 0.8;

export type ScreenshotLabel =
  | "4H bias"
  | "15M structure"
  | "Entry"
  | "Exit"
  | "Other";

export const SCREENSHOT_LABELS: ScreenshotLabel[] = [
  "4H bias",
  "15M structure",
  "Entry",
  "Exit",
  "Other",
];

/** Build the storage path for a screenshot. */
export function screenshotPath(
  userId: string,
  tradeId: string,
  filename: string
): string {
  return `${userId}/${tradeId}/${filename}`;
}

/** Generate a signed URL (60-minute expiry) for a private screenshot. */
export async function getSignedUrl(
  supabase: SupabaseClient<Database>,
  storagePath: string,
  expiresInSeconds = 3600
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Delete one or more files from storage. Returns paths that failed. */
export async function deleteScreenshotFiles(
  supabase: SupabaseClient<Database>,
  storagePaths: string[]
): Promise<string[]> {
  if (storagePaths.length === 0) return [];
  const { error } = await supabase.storage.from(BUCKET).remove(storagePaths);
  if (error) return storagePaths; // conservative: treat all as failed
  return [];
}

/**
 * Delete ALL screenshots for a trade:
 *  1. Query trade_screenshots for the paths.
 *  2. Remove the files from storage.
 *  3. Delete the rows.
 *
 * Returns an error message if anything fails, otherwise null.
 */
export async function deleteAllScreenshotsForTrade(
  supabase: SupabaseClient<Database>,
  tradeId: string
): Promise<string | null> {
  // 1. Fetch rows
  const { data: rows, error: fetchErr } = await supabase
    .from("trade_screenshots")
    .select("id, storage_path")
    .eq("trade_id", tradeId);

  if (fetchErr) return fetchErr.message;
  if (!rows || rows.length === 0) return null;

  const paths = rows.map((r) => r.storage_path);

  // 2. Delete storage files
  const failed = await deleteScreenshotFiles(supabase, paths);
  if (failed.length > 0) {
    return `Failed to delete ${failed.length} file(s) from storage.`;
  }

  // 3. Delete DB rows
  const { error: deleteErr } = await supabase
    .from("trade_screenshots")
    .delete()
    .eq("trade_id", tradeId);

  if (deleteErr) return deleteErr.message;
  return null;
}
