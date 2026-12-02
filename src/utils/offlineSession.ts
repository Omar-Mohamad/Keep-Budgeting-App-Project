import type { AccountInfo } from "@azure/msal-browser";

const OFFLINE_SESSION_KEY = "keep_offline_session_v1";

export interface OfflineSessionSnapshot {
  homeAccountId: string;
  name: string;
  username: string;
  lastAuthenticatedAt: string;
}

export function saveOfflineSession(account: AccountInfo): void {
  const snapshot: OfflineSessionSnapshot = {
    homeAccountId: account.homeAccountId,
    name: account.name || account.username,
    username: account.username,
    lastAuthenticatedAt: new Date().toISOString(),
  };
  localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify(snapshot));
}

export function getOfflineSession(): OfflineSessionSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineSessionSnapshot>;
    if (!parsed.homeAccountId || !parsed.username) return null;
    return {
      homeAccountId: parsed.homeAccountId,
      name: parsed.name || parsed.username,
      username: parsed.username,
      lastAuthenticatedAt:
        parsed.lastAuthenticatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearOfflineSession(): void {
  localStorage.removeItem(OFFLINE_SESSION_KEY);
}

export function isNetworkAuthError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return true;
  }
  if (!error || typeof error !== "object") return false;

  const err = error as { errorCode?: string; message?: string };
  const code = (err.errorCode || "").toLowerCase();
  const message = (err.message || "").toLowerCase();

  return (
    code === "network_error" ||
    code === "endpoints_resolution_error" ||
    code === "no_network_connectivity" ||
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("load failed")
  );
}