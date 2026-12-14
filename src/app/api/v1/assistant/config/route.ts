import { protect } from "@/lib/api/protect";
import { jsonOk } from "@/lib/api/handler";
import { loadAiConfig, listProvidersPublic } from "@/lib/ai/load-ai-config";
import { PRESET_PROMPTS } from "@/lib/ai/ask-assistant";

async function handleGET() {
  const cfg = await loadAiConfig();
  return jsonOk({
    active_provider: cfg.active_provider,
    active_model: cfg.active_model,
    providers: listProvidersPublic(cfg),
    presets: PRESET_PROMPTS,
  });
}
export const GET = protect(handleGET);
