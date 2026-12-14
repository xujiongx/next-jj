import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";
declare global { interface CloudflareEnv { DB: D1Database } }
export function database() { return getCloudflareContext().env.DB; }
