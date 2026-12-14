"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { WatchlistItem } from "@/types/portfolio";
import { Upload } from "lucide-react";
import { useRef } from "react";

export function WatchlistImport({
  disabled,
  onImport,
}: {
  disabled?: boolean;
  onImport: (items: WatchlistItem[]) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const importSeed = async () => {
    const res = await fetch("/seed/watchlist.json");
    if (!res.ok) throw new Error("无法读取示例持仓");
    const data = (await res.json()) as WatchlistItem[];
    await onImport(data);
  };

  const importFile = async (file: File) => {
    const text = await file.text();
    const data = JSON.parse(text) as WatchlistItem[];
    if (!Array.isArray(data)) throw new Error("JSON 必须是数组");
    await onImport(data);
  };

  return (
    <Card className="rounded-2xl border-[var(--admin-line)]">
      <CardHeader>
        <CardTitle className="text-base">导入持仓</CardTitle>
        <CardDescription>
          自选保存在当前登录账号下（D1），不会自动读取仓库里的 data/watchlist.json。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={async () => {
            if (
              !window.confirm(
                "将用项目中的完整自选列表覆盖你账号下的自选，是否继续？",
              )
            ) {
              return;
            }
            try {
              await importSeed();
            } catch (e) {
              alert(e instanceof Error ? e.message : "导入失败");
            }
          }}
        >
          导入仓库示例（你的 jjcode 清单）
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload />
          从 watchlist.json 文件导入
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (
              !window.confirm(
                `将用「${file.name}」覆盖当前账号下的自选，是否继续？`,
              )
            ) {
              return;
            }
            try {
              await importFile(file);
            } catch (err) {
              alert(err instanceof Error ? err.message : "导入失败");
            }
          }}
        />
      </CardContent>
    </Card>
  );
}