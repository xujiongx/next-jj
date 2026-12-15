import { readFile } from "node:fs/promises";
import path from "node:path";

export interface AiProviderResolved {
  id: string;
  label: string;
  base_url: string;
  api_key: string;
  models: string[];
  user_agent: string;
}

export interface AiConfigResolved {
  active_provider: string;
  active_model: string;
  user_agent: string;
  timeout_sec: number;
  providers: Record<string, Omit<AiProviderResolved, "id"> & { id?: string }>;
}

const DEFAULT_PROVIDERS = {
  xingchi: {
    id: "xingchi",
    label: "星驰",
    base_url: "https://api.xingchiapi.com",
    api_key: "",
    models: ["gpt-6.3-astra"],
    user_agent: "opencode/2.5.0",
  },
} as const;

const DEFAULT_CONFIG: AiConfigResolved = {
  active_provider: "xingchi",
  active_model: "gpt-6.3-astra",
  user_agent: "opencode/2.5.0",
  timeout_sec: 600,
  providers: JSON.parse(JSON.stringify(DEFAULT_PROVIDERS)) as AiConfigResolved["providers"],
};

function envApiKey(providerId: string): string {
  const specific = process.env[`AI_API_KEY_${providerId.toUpperCase()}`];
  if (specific?.trim()) return specific.trim();
  return process.env.AI_API_KEY?.trim() ?? "";
}

function normalizeProvider(
  raw: Record<string, unknown>,
  fallbackId: string,
): AiProviderResolved {
  const base = DEFAULT_PROVIDERS[fallbackId as keyof typeof DEFAULT_PROVIDERS];
  const pid = String(raw.id ?? fallbackId).trim() || fallbackId;
  const modelsRaw = raw.models;
  const models =
    Array.isArray(modelsRaw) && modelsRaw.length
      ? modelsRaw.map((m) => String(m))
      : [...(base?.models ?? ["gpt-6.3-astra"])];
  const fromEnv = envApiKey(pid);
  const fileKey = String(raw.api_key ?? "").trim();
  return {
    id: pid,
    label: String(raw.label ?? base?.label ?? pid),
    base_url: String(raw.base_url ?? base?.base_url ?? "").replace(/\/$/, ""),
    api_key: fromEnv || fileKey,
    models,
    user_agent: String(raw.user_agent ?? base?.user_agent ?? "opencode/2.5.0"),
  };
}

async function readAiConfigFile(): Promise<Record<string, unknown>> {
  try {
    const file = path.join(process.cwd(), "data", "ai_config.json");
    const text = await readFile(file, "utf8");
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function loadAiConfig(): Promise<AiConfigResolved> {
  const cfg: AiConfigResolved = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  const raw = await readAiConfigFile();

  if (raw.active_provider) cfg.active_provider = String(raw.active_provider);
  if (raw.active_model) cfg.active_model = String(raw.active_model);
  if (raw.user_agent) cfg.user_agent = String(raw.user_agent);
  if (raw.timeout_sec != null) cfg.timeout_sec = Number(raw.timeout_sec) || 600;

  const providersIn = raw.providers;
  if (providersIn && typeof providersIn === "object") {
    const providers: AiConfigResolved["providers"] = {};
    for (const [key, value] of Object.entries(providersIn)) {
      if (value && typeof value === "object") {
        const p = normalizeProvider(value as Record<string, unknown>, key);
        providers[key] = p;
      }
    }
    if (Object.keys(providers).length) cfg.providers = providers;
  }

  if (!(cfg.active_provider in cfg.providers)) {
    cfg.active_provider = Object.keys(cfg.providers)[0] ?? "xingchi";
  }
  const active = cfg.providers[cfg.active_provider];
  const models = active?.models ?? ["gpt-6.3-astra"];
  if (!models.includes(cfg.active_model)) {
    cfg.active_model = models[0];
  }

  const envTimeout = Number(process.env.AI_TIMEOUT_SEC);
  if (Number.isFinite(envTimeout) && envTimeout > 0) {
    cfg.timeout_sec = envTimeout;
  }

  const envBase = process.env.AI_BASE_URL?.replace(/\/$/, "");
  if (envBase && active) {
    active.base_url = envBase;
  }
  const envModel = process.env.AI_ACTIVE_MODEL?.trim();
  if (envModel) {
    if (models.includes(envModel)) cfg.active_model = envModel;
    else cfg.active_model = envModel;
  }

  return cfg;
}

export function resolveProvider(
  cfg: AiConfigResolved,
  opts?: { providerId?: string; model?: string },
): AiProviderResolved & { model: string; timeout_sec: number } {
  const providers = cfg.providers;
  let pid = opts?.providerId?.trim() || cfg.active_provider;
  if (!(pid in providers)) pid = Object.keys(providers)[0] ?? "";
  if (!pid) throw new Error("未配置可用 AI 节点");
  const raw = providers[pid];
  const p = normalizeProvider(raw as Record<string, unknown>, pid);
  const models = p.models;
  let chosen = opts?.model?.trim() || cfg.active_model;
  if (models.length && !models.includes(chosen)) chosen = models[0];
  return {
    ...p,
    model: chosen,
    timeout_sec: cfg.timeout_sec,
  };
}

export function listProvidersPublic(cfg: AiConfigResolved) {
  return Object.entries(cfg.providers).map(([id, p]) => ({
    id,
    label: p.label,
    models: p.models,
    has_api_key: Boolean(
      normalizeProvider(p as Record<string, unknown>, id).api_key,
    ),
  }));
}