import type { DataSourceAdapter } from "./types";
import { gmailAdapter } from "./gmail";
import { imessageAdapter } from "./imessage";

const adapters: DataSourceAdapter[] = [gmailAdapter, imessageAdapter];

export function getAdapters(): DataSourceAdapter[] {
  return adapters;
}

export function getAdapter(id: string): DataSourceAdapter | undefined {
  return adapters.find((a) => a.id === id);
}

/** Get adapters available on the current platform */
export function getAvailableAdapters(): DataSourceAdapter[] {
  const isMac = process.platform === "darwin";
  return adapters.filter(
    (a) => !a.platform || a.platform === "all" || (a.platform === "macos" && isMac)
  );
}
