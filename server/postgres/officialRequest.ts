export async function officialRequest(url:string,init:RequestInit={},options:{attempts?:number;delayMs?:number}={}) {
  const attempts=options.attempts??3;
  let failure:Error=new Error("Fonte indisponível");
  for(let attempt=0;attempt<attempts;attempt++) {
    try {
      const response=await fetch(url,{...init,signal:AbortSignal.timeout(20000)});
      if(response.status!==429&&response.status<500)return response;
      failure=new Error(`Fonte ${new URL(url).hostname}: HTTP ${response.status}`);
      if(attempt+1>=attempts){await response.body?.cancel();break;}
      const retryHeader=response.headers.get("Retry-After");
      const retryAfter=retryHeader===null?Number.NaN:Number(retryHeader);
      await response.body?.cancel();
      const delay=Number.isFinite(retryAfter)&&retryAfter>=0?Math.min(retryAfter*1000,10000):(options.delayMs??1000)*2**attempt;
      await new Promise((resolve)=>setTimeout(resolve,delay));
    }catch(error:any){
      failure=new Error(`Fonte ${new URL(url).hostname} indisponível (${error.cause?.code||error.message})`);
      if(attempt+1<attempts)await new Promise((resolve)=>setTimeout(resolve,(options.delayMs??1000)*2**attempt));
    }
  }
  throw failure;
}
