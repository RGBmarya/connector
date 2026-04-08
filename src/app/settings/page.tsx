"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Check, X, Info } from "lucide-react";

interface AdapterInfo {
  id: string;
  name: string;
  icon: string;
  description: string;
  authType: string;
  setupInstructions?: string;
  platform?: string;
}

interface AIConfig {
  provider: "claude" | "openai" | "ollama";
  apiKey?: string;
  model?: string;
  ollamaUrl?: string;
}

export default function SettingsPage() {
  const [adapters, setAdapters] = useState<AdapterInfo[]>([]);
  const [aiConfig, setAiConfig] = useState<AIConfig>({
    provider: "claude",
    apiKey: "",
    model: "",
    ollamaUrl: "http://localhost:11434",
  });
  const [syncStatus, setSyncStatus] = useState<Record<string, string>>({});
  const [savingAI, setSavingAI] = useState(false);
  const [aiSaved, setAiSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setAdapters(data.adapters || []);
        if (data.aiConfig) setAiConfig(data.aiConfig);
      });
  }, []);

  async function handleSync(adapterId: string) {
    setSyncStatus((s) => ({ ...s, [adapterId]: "syncing" }));
    try {
      const res = await fetch(`/api/sync/${adapterId}`, { method: "POST" });
      const data = await res.json();
      if (data.error) {
        setSyncStatus((s) => ({ ...s, [adapterId]: `error: ${data.error}` }));
      } else {
        setSyncStatus((s) => ({
          ...s,
          [adapterId]: `Done: ${data.contactsFound} contacts, ${data.interactionsFound} interactions`,
        }));
      }
    } catch {
      setSyncStatus((s) => ({ ...s, [adapterId]: "error: sync failed" }));
    }
  }

  async function saveAIConfig() {
    setSavingAI(true);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "ai_config", value: aiConfig }),
    });
    setSavingAI(false);
    setAiSaved(true);
    setTimeout(() => setAiSaved(false), 2000);
  }

  return (
    <div className="p-6 space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Configure data sources and AI</p>
      </div>

      {/* Data Sources */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Data Sources</h2>
        {adapters.map((adapter) => (
          <div key={adapter.id} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold">{adapter.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{adapter.description}</p>
                {adapter.setupInstructions && (
                  <div className="mt-2 flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    <Info className="mt-0.5 h-3 w-3 shrink-0" />
                    {adapter.setupInstructions}
                  </div>
                )}
              </div>
              <button
                onClick={() => handleSync(adapter.id)}
                disabled={syncStatus[adapter.id] === "syncing"}
                className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncStatus[adapter.id] === "syncing" ? "animate-spin" : ""}`}
                />
                Sync Now
              </button>
            </div>
            {syncStatus[adapter.id] && (
              <div className={`mt-3 flex items-center gap-2 text-sm ${
                syncStatus[adapter.id].startsWith("error")
                  ? "text-destructive"
                  : syncStatus[adapter.id] === "syncing"
                  ? "text-muted-foreground"
                  : "text-green-600"
              }`}>
                {syncStatus[adapter.id] === "syncing" ? (
                  <RefreshCw className="h-3 w-3 animate-spin" />
                ) : syncStatus[adapter.id].startsWith("error") ? (
                  <X className="h-3 w-3" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                {syncStatus[adapter.id]}
              </div>
            )}
          </div>
        ))}
      </section>

      {/* AI Configuration */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">AI Navigator</h2>
        <div className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Provider</label>
            <select
              value={aiConfig.provider}
              onChange={(e) =>
                setAiConfig((c) => ({ ...c, provider: e.target.value as AIConfig["provider"] }))
              }
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <option value="claude">Claude (Anthropic)</option>
              <option value="openai">OpenAI (GPT-4o)</option>
              <option value="ollama">Ollama (Local)</option>
            </select>
          </div>

          {aiConfig.provider !== "ollama" && (
            <div>
              <label className="mb-1 block text-sm font-medium">API Key</label>
              <input
                type="password"
                value={aiConfig.apiKey || ""}
                onChange={(e) => setAiConfig((c) => ({ ...c, apiKey: e.target.value }))}
                placeholder={
                  aiConfig.provider === "claude"
                    ? "sk-ant-..."
                    : "sk-..."
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
            </div>
          )}

          {aiConfig.provider === "ollama" && (
            <div>
              <label className="mb-1 block text-sm font-medium">Ollama URL</label>
              <input
                type="text"
                value={aiConfig.ollamaUrl || ""}
                onChange={(e) => setAiConfig((c) => ({ ...c, ollamaUrl: e.target.value }))}
                placeholder="http://localhost:11434"
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium">Model (optional)</label>
            <input
              type="text"
              value={aiConfig.model || ""}
              onChange={(e) => setAiConfig((c) => ({ ...c, model: e.target.value }))}
              placeholder={
                aiConfig.provider === "claude"
                  ? "claude-sonnet-4-20250514"
                  : aiConfig.provider === "openai"
                  ? "gpt-4o"
                  : "llama3"
              }
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            />
          </div>

          <button
            onClick={saveAIConfig}
            disabled={savingAI}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {aiSaved ? (
              <>
                <Check className="h-4 w-4" /> Saved
              </>
            ) : savingAI ? (
              "Saving..."
            ) : (
              "Save Configuration"
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
