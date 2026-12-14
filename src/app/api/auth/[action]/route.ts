import { protect } from "@/lib/api/protect";
import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/storage/database";
import { createSession, createUser, currentUser, hashPassword, rateLimit, SESSION_COOKIE, SESSION_SECONDS, tokenHash, verifyPassword, type User } from "@/lib/auth/session";
import { cookies } from "next/headers";
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10, "密码至少需要 10 位").max(128),
  name: z.string().trim().min(1).max(40).optional(),
});
const fail = (message: string, status: number) => NextResponse.json({ ok: false, error: { message } }, { status });
async function handleGET() {
  const user = await currentUser();
  return user ? NextResponse.json({ ok: true, data: user }) : fail("请先登录", 401);
}
async function handlePOST(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action === "logout") {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (token) await database().prepare("DELETE FROM sessions WHERE token_hash=?").bind(tokenHash(token)).run();
    const response = NextResponse.json({ ok: true, data: null });
    response.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }
  if (action !== "login" && action !== "register") return fail("接口不存在", 404);
  if (action === "register" && process.env.ALLOW_REGISTRATION === "false") return fail("本站暂未开放注册", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return fail("请求格式错误", 400); }
  const parsed = credentials.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message || "请输入有效的邮箱和密码", 400);
  const { email, password } = parsed.data;
  const ip = request.headers.get("cf-connecting-ip") || "direct";
  if (!await rateLimit("auth:ip:" + ip, 60, 15 * 60_000) || !await rateLimit("auth:email:" + email, 15, 15 * 60_000)) return fail("尝试次数过多，请 15 分钟后再试", 429);
  let user: User;
  if (action === "register") {
    const hash = await hashPassword(password);
    const created = await createUser(email, parsed.data.name || email.split("@")[0], hash);
    if (!created) return fail("此邮箱无法注册，请登录或使用其他邮箱", 409);
    user = created;
  } else {
    const row = await database().prepare("SELECT * FROM users WHERE email=?").bind(email).first<User & {password_hash:string}>();
    const valid = await verifyPassword(password, row?.password_hash || "00000000000000000000000000000000:" + "00".repeat(64));
    if (!row || !valid) return fail("邮箱或密码不正确", 401);
    user = { id: row.id, email: row.email, name: row.name };
  }
  const response = NextResponse.json({ ok: true, data: user });
  response.cookies.set(SESSION_COOKIE, await createSession(user.id), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS,
    secure: new URL(request.url).protocol === "https:",
  });
  return response;
}

export const GET = protect(handleGET, true);

export const POST = protect(handlePOST, true);
