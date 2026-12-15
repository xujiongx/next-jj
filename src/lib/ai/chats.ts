import { database } from "@/lib/storage/database";
import { requireUser } from "@/lib/auth/session";
import type { AskAssistantResult } from "./ask-assistant";

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type Chat = {
  id: string;
  title: string;
  updated: number;
  messages: ChatMessage[];
  provider: string;
  model: string;
  version: number;
};
export type Chats = {
  current: Chat | null;
  list: Pick<Chat, "id" | "title" | "updated">[];
};

export async function getChat(user: string, id: string): Promise<Chat | null> {
  const row = await database()
    .prepare("SELECT content FROM documents WHERE user_id=? AND name=?")
    .bind(user, "chat:" + id)
    .first<{ content: string }>();
  return row ? JSON.parse(row.content) : null;
}
export function selectChat(user: string, id: string) {
  return database()
    .prepare(
      "INSERT INTO documents(user_id,name,content) VALUES(?,'current-chat',?) ON CONFLICT(user_id,name) DO UPDATE SET content=excluded.content",
    )
    .bind(user, id);
}
export async function chats(): Promise<Chats> {
  const user = (await requireUser()).id;
  const db = database();
  const selected = await db
    .prepare(
      "SELECT content FROM documents WHERE user_id=? AND name='current-chat'",
    )
    .bind(user)
    .first<string>("content");
  const list = await db
    .prepare(
      "SELECT substr(name,6) AS id,json_extract(content,'$.title') AS title,json_extract(content,'$.updated') AS updated FROM documents WHERE user_id=? AND name GLOB 'chat:*' ORDER BY updated DESC",
    )
    .bind(user)
    .all<Chats["list"][number]>();
  return {
    current: selected ? await getChat(user, selected) : null,
    list: list.results,
  };
}
export async function saveTurn(
  user: string,
  previous: Chat | null,
  message: string,
  result: AskAssistantResult,
) {
  if (!result.reply.trim()) throw new Error("未收到有效回复，请重试");
  const id = previous?.id ?? crypto.randomUUID();
  const chat: Chat = {
    id,
    title:
      previous?.title ??
      Array.from(message.replace(/\s+/g, " ")).slice(0, 36).join(""),
    updated: Date.now(),
    provider: result.provider,
    model: result.model,
    version: (previous?.version ?? 0) + 1,
    messages: [
      ...(previous?.messages ?? []),
      { role: "user", content: message },
      { role: "assistant", content: result.reply },
    ],
  };
  const content = JSON.stringify(chat);
  if (new TextEncoder().encode(content).length > 1500000)
    throw new Error("对话过长，本轮未保存，请新建对话");
  const db = database();
  if (previous) {
    const saved = await db
      .prepare(
        "UPDATE documents SET content=?,version=version+1 WHERE user_id=? AND name=? AND version=?",
      )
      .bind(content, user, "chat:" + id, previous.version)
      .run();
    if (!saved.meta.changes)
      throw new Error("对话已更新或删除，本轮未保存，请重新加载");
  } else {
    await db.batch([
      db
        .prepare("INSERT INTO documents(user_id,name,content) VALUES(?,?,?)")
        .bind(user, "chat:" + id, content),
      selectChat(user, id),
    ]);
  }
  return chat;
}
