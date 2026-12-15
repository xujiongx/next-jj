import { z } from "zod";
import { protect } from "@/lib/api/protect";
import { jsonOk, jsonError } from "@/lib/api/handler";
import { requireUser } from "@/lib/auth/session";
import { database } from "@/lib/storage/database";
import { chats, selectChat, getChat } from "@/lib/ai/chats";

export const GET = protect(async () => jsonOk(await chats()));
export const PUT = protect(async (request: Request) => {
  const body = z
    .object({ id: z.uuid().nullable() })
    .safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError("VALIDATION_ERROR", "无效的对话");
  const { id } = body.data,
    user = (await requireUser()).id;
  if (id && !(await getChat(user, id)))
    return jsonError("NOT_FOUND", "对话不存在或已删除", 404);
  await selectChat(user, id ?? "").run();
  return jsonOk(await chats());
});
export const DELETE = protect(async (request: Request) => {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !z.uuid().safeParse(id).success)
    return jsonError("VALIDATION_ERROR", "无效的对话");
  const user = (await requireUser()).id;
  const result = await database()
    .prepare(
      "DELETE FROM documents WHERE user_id=? AND (name=? OR (name='current-chat' AND content=?))",
    )
    .bind(user, "chat:" + id, id)
    .run();
  if (!result.meta.changes)
    return jsonError("NOT_FOUND", "对话不存在或已删除", 404);
  return jsonOk(await chats());
});
