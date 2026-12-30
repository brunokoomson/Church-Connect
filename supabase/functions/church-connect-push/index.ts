import webpush from "npm:web-push@3.6.7";

type Job = { id:string; alert:string; kind:string; subscription:{endpoint:string; keys:{p256dh:string; auth:string}} };
Deno.serve(async req=>{
  const proof=req.headers.get("x-church-connect-job");
  if(req.method!=="POST"||!proof||!/^[-a-f0-9]{72}$/.test(proof))return new Response(null,{status:403});
  const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!secret)return new Response("Missing service credential",{status:500});
  let stage="start";
  async function dispatch(args:object){
    stage="database";
    const headers=new Headers({apikey:secret,"Content-Type":"application/json"});
    if(!secret.startsWith("sb_secret_"))headers.set("Authorization","Bearer "+secret);
    const response=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/church_connect_dispatch",{
      method:"POST",headers,
      body:JSON.stringify({proof,...args})
    });
    stage="rpc "+response.status;
    if(!response.ok)throw new Error(String(response.status));
    return response.json();
  }
  try{
    let batch=await dispatch({});
    if(batch.init){
      stage="key setup";
      const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
      const jwk=await crypto.subtle.exportKey("jwk",pair.privateKey);
      const raw=await crypto.subtle.exportKey("raw",pair.publicKey);
      const publicKey=btoa(String.fromCharCode(...new Uint8Array(raw))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
      batch=await dispatch({seed:{publicKey,privateKey:jwk.d}});
    }
    stage="delivery";
    const jobs:Job[]=batch.jobs;
    const results=[];
    for(let i=0;i<jobs.length;i+=10){
      results.push(...await Promise.all(jobs.slice(i,i+10).map(async ({id,alert,kind,subscription})=>{
        let code=503;
        try{
          const request=webpush.generateRequestDetails(subscription,JSON.stringify({kind}),{
            TTL:kind==="Test"?120:300,
            vapidDetails:{subject:"https://brunokoomson.github.io/Church-Connect/",...batch.keys}
          });
          const headers=new Headers(request.headers);
          headers.delete("content-length");
          const res=await fetch(subscription.endpoint,{method:"POST",headers,body:request.body,redirect:"error",signal:AbortSignal.timeout(7000)});
          code=res.status;
          await res.body?.cancel();
        }catch{ /* Unacknowledged jobs are retried by the next scheduled run. */ }
        return {id,alert,code};
      })));
    }
    if(results.length)await dispatch({results});
    return Response.json({processed:results.length});
  }catch(e){return new Response(stage,{status:e instanceof Error&&e.message==="403"?403:500})}
});
