import http from 'node:http'
import {PGlite} from './package/dist/index.js'
import {readFileSync} from 'node:fs'
const file=f=>readFileSync(f,'utf8')
const db=new PGlite()
const a='10000000-0000-4000-8000-000000000001',b=a.slice(0,-1)+'2'
await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb, created_at timestamptz default now(),email_confirmed_at timestamptz default now(), deleted_at timestamptz);
insert into auth.users(id,email,raw_user_meta_data) values ('${a}','a@example.invalid','{"full_name":"Test Administrator"}'),('${b}','b@example.invalid','{"full_name":"Demo Member"}');`)
await db.exec(file('member-profiles.sql'))
await db.exec(file('administration.sql'))
await db.exec(file('church-connect-news.sql'))
await db.exec(file('church-connect-events.sql'))
await db.exec(file('church-connect-devotions.sql'))
await db.exec(file('first-admin.sql').replace('PASTE-YOUR-USER-UID-HERE',a))
await db.exec("set role authenticated; set request.jwt.claim.sub='"+a+"'")
const today=(await db.query('select church_connect_feed() as f')).rows[0].f.devotionDay
for(const [title,date] of [['Yesterday’s test','2025-01-01'],['Older reading','2024-10-04'],['Today’s test',today]]){
 await db.query("select church_connect_write(null,'Devotions','published',$1,null)",[JSON.stringify({title,date,reference:'Psalm 23:1 · KJV',verse:'The Lord is my shepherd; I shall not want.',body:'Take a moment to give thanks.',prayer:'Lord, guide me today. Amen.'})])
}
const fake=`const user={id:'${a}',email:'a@example.invalid',user_metadata:{full_name:'Test Administrator'}};
const callback=new URLSearchParams(),authError=false,recovering=false;const auth={onAuthStateChange:f=>setTimeout(()=>f('INITIAL_SESSION',{user}),0),getSession:async()=>({data:{session:null}})};
const client={rpc:async(name,args)=>fetch('/'+name,{method:'POST',body:JSON.stringify(args||{})}).then(r=>r.json()),from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})})})};`
const allowed=['index.html','welcome.js','welcome.css','sunrise.svg','admin.html','community.html','accounts.js','content.js','feed.js','members.js','admin.js','admin.css','supabase.min.js','supabase-config.js']
const rpc={church_connect_public_events:[],church_connect_public_news:[],church_connect_overview:[],church_connect_feed:[],church_connect_manage:['person','operation'],church_connect_write:['item_id','category','publication','payload','previous']}
const server=http.createServer(async(req,res)=>{
const f=req.url.slice(1)
if(allowed.includes(f)){
 res.setHeader('Content-Type',f.endsWith('svg')?'image/svg+xml':f.endsWith('js')?'application/javascript':f.endsWith('css')?'text/css':'text/html; charset=utf-8')
 return res.end(f==='accounts.js'?fake:f.startsWith('supabase')?'':file(f))
}
if(!Object.hasOwn(rpc,f)||req.method!=='POST'){res.writeHead(404);return res.end()}
let body='';for await(const part of req)body+=part
try{
const args=JSON.parse(body),names=rpc[f]
const r=await db.query('select '+f+'('+names.map((_,i)=>'$'+(i+1)).join(',')+') as v',names.map(n=>n==='payload'?JSON.stringify(args[n]):args[n]))
res.end(JSON.stringify({data:r.rows[0].v}))
}catch(e){console.log(e.message);res.end(JSON.stringify({error:{message:e.message}}))}
})
server.listen(8011,'127.0.0.1',()=>console.log('ready'))
setTimeout(()=>server.close(),600000)



