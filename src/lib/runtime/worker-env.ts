import { getCloudflareContext } from "@opennextjs/cloudflare";

export function isCloudflareWorker(): boolean {
  try {
    getCloudflareContext();
    return true;
  } catch {
    return false;
  }
}

/** East Money NAV fetch limits — Workers default ~50 subrequests per invocation. */
export function navFetchLimits() {
  const onWorker = isCloudflareWorker();
  const fromEnv = Number(process.env.NAV_MAX_PAGES);
  const defaultMax = onWorker ? 3 : 14;
  const maxPages =
    Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : defaultMax;
  return {
    maxPages,
    pageConcurrency: onWorker ? 1 : 4,
    fundConcurrency: onWorker ? 1 : 4,
  };
}

export function effectiveNavMaxPages(requested?: number): number | undefined {
  const { maxPages } = navFetchLimits();
  if (requested == null) return maxPages;
  return Math.min(requested, maxPages);
}