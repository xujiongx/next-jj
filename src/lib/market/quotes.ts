import { ids, type Id, type Quote, type Board } from "./model";
const sina: Partial<Record<Id, string>> = {
  hkHSI: "rt_hkHSI",
  hkHSTECH: "rt_hkHSTECH",
  "us.INX": "gb_inx",
  "us.DJI": "gb_dji",
  "us.IXIC": "gb_ixic",
};
function parseTime(raw: string, convertUS: boolean) {
  const time = raw
    .replaceAll("/", "-")
    .replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "$1-$2-$3 $4:$5:$6");
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(time)) return;
  const date = new Date(time.replace(" ", "T") + "+08:00");
  if (!Number.isFinite(date.getTime())) return;
  return convertUS
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: "America/New_York",
        dateStyle: "short",
        timeStyle: "medium",
      }).format(date)
    : time;
}
export function parse(
  id: Id,
  raw: string,
  source: "腾讯" | "新浪",
): Quote | undefined {
  const t = source === "腾讯",
    us = id.startsWith("us"),
    gold = id.includes("_"),
    hk = id.startsWith("hk");
  const f = raw.split(t && !gold ? "~" : ",");
  const price = Number(f[gold ? 0 : t ? 3 : us ? 1 : hk ? 6 : 3]);
  const previous = gold
    ? Number(f[7])
    : t
      ? Number(f[4])
      : us && f[4]?.trim()
        ? price - Number(f[4])
        : us
          ? NaN
          : Number(f[hk ? 3 : 2]);
  const stamp = gold
    ? f[12] + " " + f[6]
    : t
      ? f[30]
      : us
        ? f[3]
        : hk
          ? f[17] + " " + f[18]
          : f[30] + " " + f[31];
  const time = parseTime(stamp || "", us && !t);
  if (
    !time ||
    !Number.isFinite(price) ||
    !Number.isFinite(previous) ||
    price <= 0 ||
    previous <= 0
  )
    return;
  return { price, previous, pct: (price / previous - 1) * 100, time, source };
}
async function request(t: boolean) {
  const symbol = (id: Id) => (t ? id : (sina[id] ?? id));
  const url =
    (t ? "https://qt.gtimg.cn/q=" : "https://hq.sinajs.cn/list=") +
    ids.map(symbol).join(",");
  const res = await fetch(url, {
    headers: {
      Referer: t ? "https://gu.qq.com/" : "https://finance.sina.com.cn/",
    },
    signal: AbortSignal.timeout(6500),
    cache: "no-store",
  });
  if (!res.ok) throw Error("行情服务暂不可用");
  const lines = new Map(
    Array.from(
      (await res.text()).matchAll(/(?:v_|hq_str_)([\w.]+)="([^"\n]*)"/g),
      (m) => [m[1], m[2]],
    ),
  );
  const quotes: Board["quotes"] = {};
  for (const id of ids) {
    const raw = lines.get(symbol(id));
    if (raw) quotes[id] = parse(id, raw, t ? "腾讯" : "新浪");
  }
  return quotes;
}
export async function getBoard(): Promise<Board> {
  const feeds = await Promise.allSettled([request(true), request(false)]);
  const quotes: Board["quotes"] = {};
  for (const feed of feeds)
    if (feed.status === "fulfilled")
      for (const id of ids) {
        const q = feed.value[id];
        if (q && q.time > (quotes[id]?.time ?? "")) quotes[id] = q;
      }
  return { quotes, asOf: Date.now() };
}
