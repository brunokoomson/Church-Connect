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
// Test promotion of a different, eligible member, not just self-promotion.
const c=a.slice(0,-1)+'3'
await sql(`reset role; insert into auth.users(id,email) values ('${c}','c@example.invalid')`)
await as(a)
await get("church_connect_manage('"+c+"','Approve')")
const promoteOther=()=>get("church_connect_manage('"+c+"','Promote')")
const categories=['Activities','News','Sermons','Devotions']
const post=(kind,stage)=>db.query('select church_connect_write(null,$1,$2,$3,null)',[
  kind,stage,JSON.stringify({title:'Test',date:'2030-01-01T10:00:00Z',venue:'Chapel',body:'Test content'})
])
async function verifyRestricted(role){
  await assert.rejects(promoteOther(),{code:'42501'})
  for(const kind of categories) for(const stage of ['draft','published']){
    await assert.rejects(post(kind,stage),{code:'42501'})
  }
  console.log('PASS: blocked promotion and all four draft/publish actions for',role)
}
await sql('reset role; set role anon')
await verifyRestricted('guest')
await as(b);await verifyRestricted('suspended member')
await as(a);await manage('Approve')
await as(b);await verifyRestricted('approved member')
await as(a);await manage('Promote')
await as(b);await promoteOther()
for(const kind of categories){
  await post(kind,'draft')
  await post(kind,'published')
}
await as(c)
assert.equal((await feed()).role,'admin')
assert.deepEqual((await feed()).items.map(x=>x.kind).sort(),[...categories].sort())
await as(a);await manage('Demote')
await as(b);await verifyRestricted('demoted administrator')
console.log('PASS: second administrator promoted a third and published all four categories')
console.log('PASS: setup, owner, guest, pending, approved, role changes, suspension, publishing, archive, stale writes, audit')
await sql('reset role')
await sql(file('church-connect-news.sql'))
await as(a)
const publicNews=()=>get('church_connect_public_news()')
const news=(title,audience,stage='published',publishAt='')=>db.query(
  "select church_connect_write(null,'News',$1,$2,null)",
  [stage,JSON.stringify({title,audience,body:'Example',publishAt,featured:'yes',category:'Worship',internal:'private'})])
await news('Members','members')
await news('Public','public','published','2020-07-01T10:00')
await news('Later','public','published','2099-12-01T10:00')
await news('Private future','members','published','2099-12-01T10:00')
await news('Draft','public','draft')
await news('Archived','public','archived')
await assert.rejects(news('Invalid','public','published','2030-03-31T01:30'))
await as(b)
await assert.rejects(news('Unprivileged','public'),{code:'42501'})
assert.deepEqual((await feed()).items.filter(c=>c.kind==='News').map(c=>c.details.title).sort(),['Members','Public','Test'])
await sql('reset role; set role anon')
const guestPosts=await publicNews()
assert.deepEqual(guestPosts.map(c=>c.details.title),['Public'])
assert.equal(guestPosts[0].details.internal,undefined)
console.log('PASS: public and member audience, scheduled visibility, DST gap, drafts, archives and field limits')
await db.close()

