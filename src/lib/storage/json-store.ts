import { requireUser } from "@/lib/auth/session";
import { database } from "./database";

async function documentRow(id: string, name: string) {
  return database().prepare("SELECT content,version FROM documents WHERE user_id=? AND name=?")
    .bind(id,name).first<{content:string;version:number}>();
}
export async function readJson<T>(name:string, fallback:T):Promise<T> {
  const row = await documentRow((await requireUser()).id,name);
  return row ? JSON.parse(row.content) : fallback;
}
export async function writeJson<T>(name:string, data:T) {
  const user = await requireUser();
  await database().prepare("INSERT INTO documents(user_id,name,content) VALUES(?,?,?) ON CONFLICT(user_id,name) DO UPDATE SET content=excluded.content,version=version+1")
    .bind(user.id,name,JSON.stringify(data)).run();
}
// Concurrent Workers may write a daily snapshot during a backfill. Retry against the winning revision.
export async function updateJson<T>(name:string, fallback:T, update:(value:T)=>T) {
  const {id} = await requireUser();
  for (let attempt=0;attempt<5;attempt++) {
    const row = await documentRow(id,name);
    const content = JSON.stringify(update(row ? JSON.parse(row.content) : fallback));
    if (row?.content === content) return;
    const result = await database().prepare("INSERT INTO documents(user_id,name,content) VALUES(?,?,?) ON CONFLICT(user_id,name) DO UPDATE SET content=excluded.content,version=version+1 WHERE version=?")
      .bind(id,name,content,row?.version ?? 0).run();
    if (result.meta.changes) return;
  }
  throw new Error("快照正在更新，请重试");
}
