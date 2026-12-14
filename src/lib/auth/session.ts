import { createHash, randomBytes, randomUUID, pbkdf2 as derive, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { database } from "@/lib/storage/database";

const pbkdf2 = promisify(derive);
export const SESSION_COOKIE = "jj_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 7;
export interface User { id: string; email: string; name: string }
export function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
export async function userForToken(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  return database().prepare(`SELECT u.id, u.email, u.name FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?`).bind(tokenHash(token), Date.now()).first<User>();
}
export async function currentUser() { return userForToken((await cookies()).get(SESSION_COOKIE)?.value); }
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new Error("请先登录");
  return user;
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await pbkdf2(password, salt, 100000, 64, "sha512") as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const derived = await pbkdf2(password, salt, 100000, 64, "sha512") as Buffer;
  return timingSafeEqual(derived, Buffer.from(hash, "hex"));
}
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const db = database();
  await db.batch([db.prepare("DELETE FROM sessions WHERE expires_at<=?").bind(Date.now()),
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").bind(tokenHash(token), userId, Date.now() + SESSION_SECONDS * 1000)]);
  return token;
}
export async function createUser(email: string, name: string, passwordHash: string) {
  const user = { id: randomUUID(), email, name };
  const result = await database().prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING").bind(user.id, email, name, passwordHash, Date.now()).run();
  if (!result.meta.changes) return null;
  return user;
}
export async function rateLimit(key: string, max: number, windowMs: number) {
  const db = database();
  const now = Date.now();
  const [, result] = await db.batch<{count:number}>([
    db.prepare("DELETE FROM rate_limits WHERE reset_at<=?").bind(now),
    db.prepare("INSERT INTO rate_limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count").bind(tokenHash(key), now+windowMs),
  ]);
  return result.results[0].count <= max;
}
