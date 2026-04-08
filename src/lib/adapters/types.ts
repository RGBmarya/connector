export interface DataSourceAdapter {
  /** Unique identifier, e.g. "gmail", "imessage", "twitter" */
  id: string;
  /** Display name, e.g. "Gmail", "iMessage", "X (Twitter)" */
  name: string;
  /** Lucide icon name */
  icon: string;
  /** Platform restriction — undefined means all platforms */
  platform?: "macos" | "all";
  /** Description shown in Settings */
  description: string;
  /** Instructions shown for local auth types */
  setupInstructions?: string;

  // Auth
  authType: "oauth" | "local" | "api_key" | "none";
  getAuthUrl?(): Promise<string>;
  handleCallback?(code: string): Promise<void>;
  testConnection(): Promise<{ ok: boolean; error?: string }>;

  // Sync
  sync(watermark?: string): Promise<SyncResult>;
}

export interface SyncResult {
  contacts: RawContact[];
  interactions: RawInteraction[];
  nextWatermark: string;
}

export interface RawContact {
  email?: string;
  phone?: string;
  name?: string;
  /** Unique ID within this source */
  identifier: string;
  /** Source-specific extras (company, role, etc.) */
  metadata?: Record<string, unknown>;
}

export interface RawInteraction {
  contactIdentifier: string;
  direction: "inbound" | "outbound";
  subject?: string;
  snippet: string;
  timestamp: string; // ISO 8601
  sourceMessageId: string;
  metadata?: Record<string, unknown>;
}
