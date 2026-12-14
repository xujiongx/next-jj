import { database } from "@/lib/storage/database";
export async function GET() {
  try { await database().prepare("SELECT 1 FROM users LIMIT 1").first(); return Response.json({ status: "ok" }); }
  catch { return Response.json({ status: "unavailable" }, { status: 503 }); }
}
