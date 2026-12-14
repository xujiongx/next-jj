export async function loadAiConfig() {
  const model=process.env.AI_ACTIVE_MODEL?.trim() || "";
  const base=process.env.AI_BASE_URL?.trim().replace(/\/$/, "") || "";
  const key=model && base.startsWith("https://") ? process.env.AI_API_KEY?.trim() : "";
  return { active_provider:"default",active_model:model,user_agent:"next-jj",timeout_sec:120,
    provider:{id:"default",label:"站点助手",models:model?[model]:[],model,base_url:base,api_key:key||"",user_agent:"next-jj",timeout_sec:120} };
}
type Config = Awaited<ReturnType<typeof loadAiConfig>>;
export function resolveProvider(cfg:Config) { return cfg.provider; }
export function listProvidersPublic(cfg:Config) {
  const {id,label,models,api_key}=cfg.provider;
  return [{id,label,models,has_api_key:Boolean(api_key)}];
}
