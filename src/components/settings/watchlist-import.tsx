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
    if(window.confirm('预览 '+data.length+' 项持仓（仅覆盖持仓，不导入交易记录）\n'+data.slice(0,8).map(i=>i.code+' '+i.name+' · '+i.shares+' 份').join('\n')+'\n确认替换？'))await onImport(data);
  };

  const importFile = async (file: File) => {
    const text = await file.text();
    const parsed=JSON.parse(text);const data:WatchlistItem[]=Array.isArray(parsed)?parsed:parsed.items;
    if (!Array.isArray(data)) throw new Error("JSON 必须是数组");
    if(window.confirm('预览 '+data.length+' 项持仓（仅覆盖持仓，不导入交易记录）\n'+data.slice(0,8).map(i=>i.code+' '+i.name+' · '+i.shares+' 份').join('\n')+'\n确认替换？'))await onImport(data);
  };

  return (
    <Card className="rounded-2xl border-[var(--admin-line)]">
      <CardHeader>
        <CardTitle className="text-base">导入持仓</CardTitle>
        <CardDescription>
          导入会替换当前账号的持仓，请先核对文件。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2 max-sm:[&_button]:flex-1">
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
          导入示例
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload />
          导入文件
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