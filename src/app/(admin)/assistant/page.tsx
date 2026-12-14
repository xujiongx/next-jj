"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { askAssistantStream } from "@/lib/http/assistant-stream";
import { api } from "@/lib/http/client";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useMemo, useState } from "react";

interface AssistantConfig {
  active_provider: string;
  active_model: string;
  providers: Array<{
    id: string;
    label: string;
    models: string[];
    has_api_key: boolean;
  }>;
  presets: Array<{ key: string; label: string; text: string }>;
}

export default function AssistantPage() {
  usePortfolio();

  const { data: cfg } = useQuery({
    queryKey: ["assistant-config"],
    queryFn: () => api.get<AssistantConfig>("/api/v1/assistant/config"),
  });

  const [provider, setProvider] = useState<string | undefined>();
  const [model, setModel] = useState<string | undefined>();
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const activeProvider = provider ?? cfg?.active_provider ?? "";
  const providerMeta = useMemo(
    () => cfg?.providers.find((p) => p.id === activeProvider),
    [cfg, activeProvider],
  );
  const activeModel =
    model ??
    cfg?.active_model ??
    providerMeta?.models[0] ??
    "";

  const send = async () => {
    const text = message.trim();
    if (!text || loading) return;
    setHistory((h) => [...h, { role: "user", content: text }]);
    setMessage("");
    setLoading(true);
    setStatusText("正在连接…");
    setHistory((h) => [...h, { role: "assistant", content: "" }]);

    try {
      const prior = history.slice(-6);
      await askAssistantStream(
        {
          message: text,
          provider: activeProvider,
          model: activeModel,
          history: prior,
        },
        {
          onStatus: (phase, detail) => {
            const labels: Record<string, string> = {
              started: "请求已发送",
              context: "正在加载持仓上下文",
              model: "已调用大模型，等待首字",
            };
            setStatusText(detail ?? labels[phase] ?? phase);
          },
          onDelta: (delta) => {
            setStatusText(null);
            setHistory((h) => {
              const copy = [...h];
              const last = copy[copy.length - 1];
              if (last?.role === "assistant") {
                copy[copy.length - 1] = {
                  ...last,
                  content: last.content + delta,
                };
              }
              return copy;
            });
          },
        },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "请求失败";
      setHistory((h) => {
        const copy = [...h];
        const last = copy[copy.length - 1];
        if (last?.role === "assistant" && !last.content) {
          copy[copy.length - 1] = { role: "assistant", content: msg };
        } else {
          copy.push({ role: "assistant", content: msg });
        }
        return copy;
      });
    } finally {
      setLoading(false);
      setStatusText(null);
    }
  };

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AI 助手</h1>
        <p className="text-sm text-muted-foreground">
          {providerMeta?.has_api_key ? "发送问题时，你的持仓和近期对话将一并发送给站点配置的 AI 服务。" : "站点暂未启用 AI 助手。你仍可使用收益统计和资产分析。"}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(cfg?.presets ?? []).map((p) => (
          <Button
            key={p.key}
            variant="outline"
            size="sm"
            onClick={() => setMessage(p.text)}
          >
            {p.label}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Select
          value={activeProvider}
          onValueChange={(v) => {
            if (v) setProvider(v);
            setModel(undefined);
          }}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="节点" />
          </SelectTrigger>
          <SelectContent>
            {(cfg?.providers ?? []).map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.label}
                {!p.has_api_key ? "（未配置 Key）" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={activeModel}
          onValueChange={(v) => v && setModel(v)}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="模型" />
          </SelectTrigger>
          <SelectContent>
            {(providerMeta?.models ?? []).map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="rounded-2xl border-[var(--admin-line)]">
        <CardHeader>
          <CardTitle className="text-base">对话</CardTitle>
        </CardHeader>
        <CardContent className="max-h-[420px] space-y-3 overflow-y-auto">
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              选择预设或输入问题；需在环境变量或 data/ai_config 配置 API Key
            </p>
          ) : (
            history.map((m, i) => (
              <div
                key={i}
                className={
                  m.role === "user"
                    ? "ml-8 rounded-xl bg-[var(--admin-bg)] px-3 py-2 text-sm whitespace-pre-wrap"
                    : "mr-8 rounded-xl border px-3 py-2 text-sm whitespace-pre-wrap"
                }
              >
                {m.content || (loading && i === history.length - 1 ? "…" : "")}
              </div>
            ))
          )}
          {loading && statusText ? (
            <p className="text-xs text-muted-foreground animate-pulse">
              {statusText}
              {statusText?.includes("首字") || statusText?.includes("推理")
                ? " — 终端里 POST 要跑完才会打日志，这期间后台通常已有记录"
                : "（首次在开发模式会编译 /api/v1/assistant/ask，约数秒）"}
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-col gap-2 border-t pt-4">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            placeholder="输入问题…"
          />
          <Button disabled={loading || !providerMeta?.has_api_key} onClick={send} className="w-full sm:w-auto">
            <Send className={loading ? "animate-pulse" : ""} />
            {loading ? "流式生成中…" : "发送"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}