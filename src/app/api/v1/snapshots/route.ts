import { protect } from "@/lib/api/protect";
import { jsonOk } from "@/lib/api/handler";
import { loadAssetSnapshots } from "@/lib/portfolio/asset-snapshot-service";

async function handleGET() {
  const rows = await loadAssetSnapshots();
  return jsonOk(rows);
}
export const GET = protect(handleGET);
