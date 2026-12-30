// Isolated PostgreSQL test only. Run with node test-admin.mjs after installing @electric-sql/pglite.
import {PGlite} from './package/dist/index.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite(), sql=s=>db.exec(s), file=f=>readFileSync(f,'utf8')
const a='10000000-0000-4000-8000-000000000001',b=a.slice(0,-1)+'2'
const as=uid=>sql("reset role; set role authenticated; set request.jwt.claim.sub='"+uid+"'")
const get=async expr=>(await db.query("select "+expr+" as v")).rows[0].v
await sql(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb, created_at timestamptz default now(),email_confirmed_at timestamptz default now(), deleted_at timestamptz);
insert into auth.users(id,email) values ('${a}','a@example.invalid'),('${b}','b@example.invalid');`)
await sql(file('member-profiles.sql'))
await sql(file('administration.sql'))
const boot=file('first-admin.sql').replace('PASTE-YOUR-USER-UID-HERE',a)
await sql(boot)
await assert.rejects(sql(boot))
await sql('set role anon')
await assert.rejects(get('church_connect_feed()'))
await as(b)
const feed=()=>get('church_connect_feed()'),overview=()=>get('church_connect_overview()')
const manage=op=>get("church_connect_manage('"+b+"','"+op+"')")
const write=stage=>get("church_connect_write(null,'News','"+stage+"','{\"title\":\"Example\"}',null)")
assert.equal((await feed()).status,'pending')
await assert.rejects(overview())
await assert.rejects(manage('Promote'))
await assert.rejects(write('published'))
await assert.rejects(sql("update church_connect_private.members set role='admin'"))
await as(a)
assert.equal((await overview()).members.length,2)
await assert.rejects(get("church_connect_manage('"+a+"','Demote')"))
await write('draft');const id=await write('published')
await as(b);assert.equal((await feed()).items.length,0)
await as(a);await manage('Approve')
await as(b);assert.equal((await feed()).items.length,1)
await assert.rejects(overview())
await as(a);await manage('Promote')
await as(b);assert.equal((await overview()).items.length,2)
await as(a);await manage('Demote');await manage('Suspend')
await as(b);assert.equal((await feed()).items.length,0);await assert.rejects(overview())
await as(a)
const when=(await overview()).items.find(c=>c.id===id).changed
const archive=()=>get("church_connect_write('"+id+"','News','archived','{\"title\":\"Example\"}','"+when+"')")
await archive();await assert.rejects(archive())
assert.equal((await feed()).items.length,0)
assert.equal((await overview()).audit.length,8)
console.log('PASS: setup, owner, guest, pending, approved, role changes, suspension, publishing, archive, stale writes, audit')
await db.close()

