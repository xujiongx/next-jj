import { protect } from "@/lib/api/protect";
import { z } from "zod";
import { jsonError } from "@/lib/api/handler";

const bodySchema = z.object({
  message: z.string().min(1).max(8000),
  model: z.string().optional(),
  provider: z.string().optional(),
  stream: z.boolean().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(8000),
      }),
    ).max(12)
    .optional(),
});

async function handlePOST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("VALIDATION_ERROR", "Invalid JSON body", 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", "消息格式错误", 400, parsed.error.flatten());
  }

  const { message, model, provider, stream, history } = parsed.data;
  const { askAssistant } = await import("@/lib/ai/ask-assistant");

  try {
    if (stream) {
      const encoder = new TextEncoder();

      const readable = new ReadableStream({
        async start(controller) {
          const send = (event: string, data: unknown) => {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          };
          send("status", { phase: "started", detail: "请求已到达服务端" });
          try {
            const result = await askAssistant(
              {
                message,
                model,
                providerId: provider,
                history,
              },
              {
                onDelta: (delta) => send("delta", { delta }),
                onStatus: (phase, detail) =>
                  send("status", { phase, detail }),
              },
            );
            send("done", result);
            controller.close();
          } catch (e) {
            send("error", {
              message: e instanceof Error ? e.message : String(e),
            });
            controller.close();
          }
        },
      });

      return new Response(readable, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const result = await askAssistant({
      message,
      model,
      providerId: provider,
      history,
    });

    const { jsonOk } = await import("@/lib/api/handler");
    return jsonOk(result);
  } catch (e) {
    return jsonError(
      "UPSTREAM_ERROR",
      e instanceof Error ? e.message : "AI 调用失败",
      502,
    );
  }
}
export const POST = protect(handlePOST);
