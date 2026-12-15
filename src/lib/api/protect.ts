import { currentUser, rateLimit } from "@/lib/auth/session";
import { NextResponse } from "next/server";

export function protect<T extends unknown[]>(handler:(request:Request,...args:T)=>Promise<Response>,auth=false) {
  return async (request:Request,...args:T)=>{
    const fail=(message:string,status:number)=> NextResponse.json({ok:false,error:{message}},{status});
    const url=new URL(request.url);
    const write=request.method!=="GET" && request.method!=="HEAD";
    if(write && request.headers.get("origin") !== (process.env.APP_ORIGIN || url.origin)) return fail("请求来源无效",403);
    if(Number(request.headers.get("content-length"))>256000) return fail("请求内容过大",413);
    if(!auth){
      const user=await currentUser();
      if(!user) return fail("登录已过期，请重新登录",401);
      const ai=url.pathname.endsWith("/assistant/ask");
      if(write && !await rateLimit((ai?"ai:":"write:")+user.id,ai?10:60,60000)) return fail("操作太频繁，请稍后重试",429);
    }
    const result=await handler(request,...args);
    result.headers.set("Cache-Control","private, no-store, no-transform");
    return result;
  };
}
