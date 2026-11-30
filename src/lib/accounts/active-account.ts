import { cookies } from "next/headers";
import type { AccountRow } from "@/types/database";

export const ACTIVE_ACCOUNT_COOKIE = "tradelog_account_id";

export async function resolveActiveAccount(
  accounts: AccountRow[]
): Promise<AccountRow | null> {
  if (accounts.length === 0) {
    return null;
  }

  const cookieStore = await cookies();
  const savedId = cookieStore.get(ACTIVE_ACCOUNT_COOKIE)?.value;

  if (savedId) {
    const matched = accounts.find((acc) => acc.id === savedId);
    if (matched) {
      return matched;
    }
  }

  return accounts.find((acc) => !acc.is_archived) ?? accounts[0] ?? null;
}
