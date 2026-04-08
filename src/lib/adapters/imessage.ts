import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import type { DataSourceAdapter, SyncResult } from "./types";

const execFileAsync = promisify(execFile);

export const imessageAdapter: DataSourceAdapter = {
  id: "imessage",
  name: "iMessage",
  icon: "MessageSquare",
  platform: "macos",
  description: "Import contacts and messages from your macOS iMessage database.",
  setupInstructions:
    "Requires macOS with Full Disk Access granted to Terminal (or your IDE) in System Settings > Privacy & Security > Full Disk Access.",
  authType: "local",

  async testConnection(): Promise<{ ok: boolean; error?: string }> {
    try {
      const scriptPath = path.join(process.cwd(), "scripts", "ingest_imessage.py");
      const { stdout } = await execFileAsync("python3", [scriptPath, "--test"]);
      const result = JSON.parse(stdout);
      return result.ok
        ? { ok: true }
        : { ok: false, error: result.error || "Cannot access iMessage database" };
    } catch (e) {
      return {
        ok: false,
        error:
          e instanceof Error
            ? e.message
            : "Failed to access iMessage database. Ensure Full Disk Access is granted.",
      };
    }
  },

  async sync(watermark?: string): Promise<SyncResult> {
    const scriptPath = path.join(process.cwd(), "scripts", "ingest_imessage.py");
    const args = ["--sync"];
    if (watermark) args.push("--watermark", watermark);

    const { stdout } = await execFileAsync("python3", [scriptPath, ...args], {
      maxBuffer: 50 * 1024 * 1024,
    });

    return JSON.parse(stdout) as SyncResult;
  },
};
