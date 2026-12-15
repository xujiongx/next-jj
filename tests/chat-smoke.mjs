// Run against local wrangler dev --port 8794 --var AI_BASE_URL:http://127.0.0.1:19876 --var AI_API_KEY_XINGCHI:local-test
import { createServer } from "node:http";
import assert from "node:assert/strict";
const base = "http://localhost:8794";
const inputs = [];
const mock = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  inputs.push(JSON.parse(body).input);
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end('data: {"type":"response.output_text.delta","delta":"测试回复"}\n\n');
}).listen(19876, "127.0.0.1");
const path = "/api/v1/assistant/chats";
async function call(cookie, method = "GET", body, url = path, status = 200) {
  const r = await fetch(base + url, {
    method,
    headers: { cookie, origin: base, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  assert.equal(r.status, status, text.slice(0, 150));
  if (!cookie) return r.headers.get("set-cookie").split(";")[0];
  if (body?.stream && status === 200) {
    assert.match(text, /event: done/, text.slice(-250));
    return;
  }
  return JSON.parse(text).data;
}
try {
  const register = () =>
    call(
      "",
      "POST",
      {
        name: "会话测试",
        email: crypto.randomUUID() + "@example.com",
        password: "Test-password-9472",
      },
      "/api/auth/register",
    );
  const a = await register(),
    b = await register();
  const ask = (message, chatId = null, version = 0, status = 200) =>
    call(
      a,
      "POST",
      { message, chatId, version, stream: true },
      "/api/v1/assistant/ask",
      status,
    );
  await ask("问题一");
  const { id } = (await call(a)).current;
  assert.deepEqual((await call(b)).list, []);
  await call(b, "PUT", { id }, path, 404);
  await call(b, "DELETE", undefined, path + "?id=" + id, 404);
  assert.equal((await call(a, "PUT", { id: null })).current, null);
  await ask("问题二");
  const other = (await call(a)).current.id;
  assert.equal(inputs[1].length, 1);
  await call(a, "PUT", { id });
  assert.equal((await call(a)).current.id, id);
  await ask("继续", id, 1);
  assert.deepEqual(
    inputs[2].slice(0, 2).map((m) => m.content[0].text),
    ["问题一", "测试回复"],
  );
  await ask("重复", id, 1, 409);
  assert.equal(
    (await call(a, "DELETE", undefined, path + "?id=" + other)).current.messages
      .length,
    4,
  );
  await call(a, "DELETE", undefined, path + "?id=" + id);
  assert.deepEqual(await call(a), { current: null, list: [] });
  await ask("已删除", id, 2, 404);
  console.log("PASS chat restore, context, conflict, isolation and deletion");
} finally {
  mock.close();
}
