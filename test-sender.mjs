// Deno --allow-env with fake Supabase and push service, no network or production keys.
import webpush from 'npm:web-push@3.6.7'
import assert from 'node:assert/strict'
let handler,sent=false,done=false
Deno.serve=fn=>handler=fn
Deno.env.set('SUPABASE_URL','https://example.invalid')
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','test')
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:webpush.generateVAPIDKeys().publicKey,auth:'a'.repeat(22)}}
globalThis.fetch=async(url,init)=>{
 if(url===subscription.endpoint){
  assert.match(init.headers.get('authorization'),/^vapid /i)
  assert.equal(init.headers.get('content-encoding'),'aes128gcm')
  assert.ok(init.body.length>30)
  sent=true
  return new Response(null,{status:201})
 }
 assert.ok(url.startsWith('https://example.invalid/'))
 const data=JSON.parse(init.body)
 if(data.results){assert.equal(data.results[0].code,201);done=true;return Response.json({})}
 if(!data.seed)return Response.json({init:true})
 return Response.json({keys:data.seed,jobs:[{id:'example',alert:'test',kind:'Test',subscription}]})
}
await import('./supabase/functions/church-connect-push/index.ts')
assert.equal((await handler(new Request('https://example.invalid'))).status,403)
const result=await handler(new Request('https://example.invalid',{method:'POST',headers:{'x-church-connect-job':'b'.repeat(72)}}))
assert.equal(result.status,200);assert.ok(sent&&done)
console.log('PASS: protected scheduler, VAPID setup, encrypted test message and acknowledgement')
