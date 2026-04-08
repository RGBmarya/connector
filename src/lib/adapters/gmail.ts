import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import type { DataSourceAdapter, SyncResult } from "./types";
import { prisma } from "@/lib/db";

const execFileAsync = promisify(execFile);

export const gmailAdapter: DataSourceAdapter = {
  id: "gmail",
  name: "Gmail",
  icon: "Mail",
  description: "Import contacts and emails from your Gmail account via Google API.",
  authType: "oauth",

  async getAuthUrl(): Promise<string> {
    const setting = await prisma.setting.findUnique({ where: { key: "gmail_credentials" } });
    if (!setting) {
      throw new Error("Gmail credentials not configured. Upload credentials.json in Settings.");
    }
    const scriptPath = path.join(process.cwd(), "scripts", "ingest_gmail.py");
    const { stdout } = await execFileAsync("python3", [scriptPath, "--auth-url"], {
      env: { ...process.env, GMAIL_CREDENTIALS: setting.value },
    });
    return stdout.trim();
  },

  async handleCallback(code: string): Promise<void> {
    const setting = await prisma.setting.findUnique({ where: { key: "gmail_credentials" } });
    if (!setting) throw new Error("Gmail credentials not configured.");
    const scriptPath = path.join(process.cwd(), "scripts", "ingest_gmail.py");
    const { stdout } = await execFileAsync(
      "python3",
      [scriptPath, "--exchange-code", code],
      { env: { ...process.env, GMAIL_CREDENTIALS: setting.value } }
    );
    // Store the token
    await prisma.setting.upsert({
      where: { key: "gmail_token" },
      update: { value: stdout.trim() },
      create: { key: "gmail_token", value: stdout.trim() },
    });
  },

  async testConnection(): Promise<{ ok: boolean; error?: string }> {
    const token = await prisma.setting.findUnique({ where: { key: "gmail_token" } });
    if (!token) return { ok: false, error: "Not connected. Please authenticate with Gmail." };
    try {
      const scriptPath = path.join(process.cwd(), "scripts", "ingest_gmail.py");
      await execFileAsync("python3", [scriptPath, "--test"], {
        env: { ...process.env, GMAIL_TOKEN: token.value },
      });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Connection test failed" };
    }
  },

  async sync(watermark?: string): Promise<SyncResult> {
    const token = await prisma.setting.findUnique({ where: { key: "gmail_token" } });
    const creds = await prisma.setting.findUnique({ where: { key: "gmail_credentials" } });
    if (!token || !creds) throw new Error("Gmail not connected");

    const scriptPath = path.join(process.cwd(), "scripts", "ingest_gmail.py");
    const args = ["--sync"];
    if (watermark) args.push("--watermark", watermark);

    const { stdout } = await execFileAsync("python3", [scriptPath, ...args], {
      env: {
        ...process.env,
        GMAIL_TOKEN: token.value,
        GMAIL_CREDENTIALS: creds.value,
      },
      maxBuffer: 50 * 1024 * 1024, // 50MB buffer for large inboxes
    });

    return JSON.parse(stdout) as SyncResult;
  },
};
