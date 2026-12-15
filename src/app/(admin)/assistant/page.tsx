"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { AssistantMarkdown } from "@/components/admin/assistant-markdown";
import type { Chats, Chat } from "@/lib/ai/chats";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Send, History, Plus, Trash2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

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

const url = "/api/v1/assistant/chats";
const key = ["assistant-chats"];
export default function AssistantPage() {
  usePortfolio();
  const qc = useQueryClient();
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: key,
    queryFn: () => api.get<Chats>(url),
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  if (!data)
    return (
      <div>
        {isError ? (
          <Button onClick={() => refetch()}>对话加载失败，重试</Button>
        ) : (
          "正在还原对话…"
        )}
      </div>
    );
  const disabled = busy || loading || isFetching;
  const change = async (id: string | null, remove = false) => {
    if (disabled) return;
    if (
      remove &&
      !window.confirm("确定删除这条对话和全部消息吗？删除后无法恢复。")
    )
      return;
    setBusy(true);
    try {
      const next = remove
        ? await api.delete<Chats>(url + "?id=" + id)
        : await api.put<Chats>(url, { id });
      qc.setQueryData(key, next);
      if (!remove) {
        setOpen(false);
        setRevision((n) => n + 1);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "操作失败");
      await refetch();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">AI 助手</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            <History />
            历史对话
          </Button>
          <Button size="sm" disabled={disabled} onClick={() => change(null)}>
            <Plus />
            新对话
          </Button>
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogTitle>历史对话</DialogTitle>
          <DialogDescription>
            按最近更新时间排序，点击标题继续对话。
          </DialogDescription>
          <div className="max-h-[60dvh] min-w-0 space-y-1 overflow-auto">
            {!data.list.length && (
              <p className="py-8 text-center text-muted-foreground">
                完成首次问答后，对话会自动保存在这里。
              </p>
            )}
            {data.list.map((c) => (
              <div
                className="flex items-center gap-1 rounded-xl px-2 hover:bg-muted aria-current:bg-muted"
                key={c.id}
                aria-current={c.id === data.current?.id}
              >
                <button
                  disabled={disabled}
                  className="min-w-0 flex-1 cursor-pointer p-2 text-left"
                  onClick={() => change(c.id)}
                >
                  <span className="block truncate font-medium">{c.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(c.updated).toLocaleString("zh-CN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}{" "}
                    · {c.id === data.current?.id ? "当前对话" : "继续对话"}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  aria-label={"删除对话 " + c.title}
                  onClick={() => change(c.id, true)}
                >
                  <Trash2 className="text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <Conversation
        key={[data.current?.id, data.current?.version, revision].join("-")}
        chat={data.current}
        loading={loading}
        setLoading={setLoading}
        disabled={disabled}
        restore={() => change(data.current?.id ?? null)}
        refresh={async () => {
          const result = await refetch();
          if (result.isError) toast.error("已保存，请刷新页面查看最新对话");
        }}
      />
    </div>
  );
}
function Conversation({
  chat,
  loading,
  setLoading,
  disabled,
  restore,
  refresh,
}: {
  chat: Chat | null;
  loading: boolean;
  setLoading: (value: boolean) => void;
  disabled: boolean;
  restore: () => void;
  refresh: () => Promise<void>;
}) {
  const { data: cfg } = useQuery({
    queryKey: ["assistant-config"],
    queryFn: () => api.get<AssistantConfig>("/api/v1/assistant/config"),
  });

  const [provider, setProvider] = useState<string | undefined>(chat?.provider);
  const [model, setModel] = useState<string | undefined>(chat?.model);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<
    { role: "user" | "assistant"; content: string }[]
  >(chat?.messages ?? []);

  const [statusText, setStatusText] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [history, statusText, loading]);

  const onMessagesScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
  };

  const activeProvider = provider ?? cfg?.active_provider ?? "";
  const providerMeta = useMemo(
    () => cfg?.providers.find((p) => p.id === activeProvider),
    [cfg, activeProvider],
  );
  const activeModel =
    model ?? cfg?.active_model ?? providerMeta?.models[0] ?? "";

  const send = async () => {
    const text = message.trim();
    if (!text || disabled) return;
    stickToBottomRef.current = true;
    setHistory((h) => [...h, { role: "user", content: text }]);
    setMessage("");
    setLoading(true);
    setStatusText("正在连接…");
    setHistory((h) => [...h, { role: "assistant", content: "" }]);

    try {
      const done = await askAssistantStream(
        {
          message: text,
          provider: activeProvider,
          model: activeModel,
          chatId: chat?.id ?? null,
          version: chat?.version ?? 0,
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
      setHistory((h) => [
        ...h.slice(0, -1),
        { role: "assistant", content: done.reply },
      ]);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "请求失败");
      setHistory(chat?.messages ?? []);
      setMessage(text);
    } finally {
      setLoading(false);
      setStatusText(null);
    }
  };

  return (
    <div className="w-full space-y-4">
      <div>
        <p className="text-sm text-muted-foreground">
          {providerMeta?.has_api_key
            ? "发送问题时，你的持仓和近期对话将一并发送给站点配置的 AI 服务。"
            : "站点暂未启用 AI 助手。你仍可使用收益统计和资产分析。"}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(cfg?.presets ?? []).map((p) => (
          <Button
            key={p.key}
            variant="outline"
            size="sm"
            disabled={disabled}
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
          <SelectTrigger className="max-sm:w-full sm:w-[160px]">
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
        <Select value={activeModel} onValueChange={(v) => v && setModel(v)}>
          <SelectTrigger className="max-sm:w-full sm:w-[180px]">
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
          <div className="flex min-w-0 items-center justify-between gap-2">
            <CardTitle className="truncate text-base">
              {chat?.title ?? "新对话"}
            </CardTitle>
            {chat && (
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={restore}
              >
                <RotateCcw />
                还原当前对话
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent
          ref={scrollRef}
          onScroll={onMessagesScroll}
          className="[overflow-wrap:anywhere] max-h-[min(52dvh,480px)] min-h-32 sm:min-h-[240px] space-y-3 overflow-y-auto overscroll-contain"
        >
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              选择上方的预设，或输入你想了解的问题。完整问答会自动保存。
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {history.map((m, i) => (
                <div
                  key={i}
                  className={`flex w-full ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={
                      m.role === "user"
                        ? "w-fit max-w-[88%] rounded-2xl bg-[var(--admin-bg)] px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground sm:max-w-[78%]"
                        : "w-full max-w-full rounded-2xl border border-[var(--admin-line)] bg-card px-4 py-3 sm:max-w-[96%]"
                    }
                  >
                    {m.role === "assistant" ? (
                      m.content ? (
                        <AssistantMarkdown content={m.content} />
                      ) : loading && i === history.length - 1 ? (
                        <span className="text-sm text-muted-foreground">…</span>
                      ) : null
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {loading && statusText ? (
            <p className="text-xs text-muted-foreground animate-pulse">
              {statusText}
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-col gap-2 border-t pt-4">
          <Textarea
            disabled={disabled}
            maxLength={8000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            placeholder="输入问题…"
          />
          <Button
            disabled={disabled || !message.trim() || !providerMeta?.has_api_key}
            onClick={send}
            className="w-full sm:w-auto"
          >
            <Send className={loading ? "animate-pulse" : ""} />
            {loading ? "流式生成中…" : "发送"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
