"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

const STORAGE_EVENT = "tradelog:persisted-ui";

function subscribeToPersistedKey(
  key: string | undefined,
  onStoreChange: () => void
): () => void {
  if (!key || typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      onStoreChange();
    }
  };

  const handleCustom = (event: Event) => {
    const detail = (event as CustomEvent<{ keys?: string[] }>).detail;
    if (!detail?.keys || detail.keys.includes(key)) {
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(STORAGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(STORAGE_EVENT, handleCustom);
  };
}

function readPersistedBoolean(
  key: string | undefined,
  defaultValue: boolean
): boolean {
  if (!key || typeof window === "undefined") {
    return defaultValue;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // Ignore storage read failures in restricted environments
  }
  return defaultValue;
}

export function setPersistedBooleans(updates: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  const keys = Object.keys(updates);
  try {
    for (const key of keys) {
      window.localStorage.setItem(key, String(updates[key]));
    }
  } catch {
    // Ignore storage write failures
  }
  window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { keys } }));
}

export function usePersistedBoolean(
  storageKey: string | undefined,
  defaultValue = true
): [boolean, (next: boolean | ((prev: boolean) => boolean)) => void] {
  const [localState, setLocalState] = useState(defaultValue);

  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      subscribeToPersistedKey(storageKey, onStoreChange),
    [storageKey]
  );

  const getSnapshot = useCallback(
    () => readPersistedBoolean(storageKey, defaultValue),
    [storageKey, defaultValue]
  );

  const getServerSnapshot = useCallback(() => defaultValue, [defaultValue]);

  const storedValue = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  const value = storageKey ? storedValue : localState;

  const setValue = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      if (!storageKey) {
        setLocalState(next);
        return;
      }
      const current = readPersistedBoolean(storageKey, defaultValue);
      const resolved = typeof next === "function" ? next(current) : next;
      setPersistedBooleans({ [storageKey]: resolved });
    },
    [storageKey, defaultValue]
  );

  return [value, setValue];
}
