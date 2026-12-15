"use client";
import { useState, type FormEvent } from "react";
import { Wallet, ArrowRight, ShieldCheck, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/http/client";
import { localCacheClearNamespace } from "@/lib/cache/local-cache";

export default function LoginPage() {
  const [register, setRegister] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true); setError("");
    try {
      await api.post(register ? "/api/auth/register" : "/api/auth/login", {
        email: form.get("email"), password: form.get("password"),
        ...(register ? { name: form.get("name") } : {}),
      });
      await localCacheClearNamespace();
      window.location.replace("/");
    } catch (e) { setError(e instanceof Error ? e.message : "暂时无法登录，请重试"); setPending(false); }
  }
  return (
    <main className="flex min-h-dvh bg-[#f5f7fb]">
      <section className="hidden w-[48%] flex-col justify-between bg-slate-950 p-12 text-white lg:flex">
        <div className="flex items-center gap-3 text-lg font-semibold"><Wallet className="text-sky-400" /> 资产管理</div>
        <div className="max-w-md space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-4 py-2 text-sm text-sky-300"><TrendingUp size={16} /> 让每一笔资产，清晰可见</span>
          <h1 className="text-5xl font-semibold leading-tight">看清资产全貌，<br />从容管理每一天。</h1>
          <p className="leading-8 text-slate-400">汇总基金与银行理财，追踪收益、洞察配置，让你的投资记录井井有条。</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-slate-400"><ShieldCheck size={18} /> 独立账户 · 私有持仓 · 安全访问</p>
      </section>
      <section className="flex flex-1 items-center justify-center px-6 py-6 sm:py-12">
        <div className="w-full max-w-sm">
          <div className="mb-10 flex items-center gap-2 font-semibold lg:hidden"><Wallet className="text-sky-600" /> 资产管理</div>
          <h2 className="text-3xl font-semibold tracking-tight">{register ? "创建你的账户" : "欢迎回来"}</h2>
          <p className="mt-3 text-sm text-slate-500">{register ? "开始记录属于你的资产与收益。" : "登录后，继续查看你的资产与收益。"}</p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            {register ? <div className="space-y-2"><Label htmlFor="name">称呼</Label><Input id="name" name="name" autoComplete="nickname" maxLength={40} required disabled={pending} /></div> : null}
            <div className="space-y-2"><Label htmlFor="email">邮箱</Label><Input id="email" name="email" type="email" autoComplete="username" placeholder="you@example.com" maxLength={254} required disabled={pending} /></div>
            <div className="space-y-2"><Label htmlFor="password">密码</Label><Input id="password" name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={10} maxLength={128} placeholder="至少 10 位" required disabled={pending} /></div>
            {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
            <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? "正在处理…" : register ? "注册并开始使用" : "登录"}<ArrowRight size={16} /></Button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">{register ? "已经有账户？" : "还没有账户？"}<button className="ml-2 font-medium text-sky-700 hover:underline" disabled={pending} onClick={() => { setRegister(!register); setError(""); }}>{register ? "前往登录" : "创建账户"}</button></p>
          <p className="mt-10 text-center text-xs leading-6 text-slate-400">数据仅用于个人资产记录。行情可能延迟，分析内容仅供参考。</p>
        </div>
      </section>
    </main>
  );
}
