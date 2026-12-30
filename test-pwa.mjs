import {readFileSync as read} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const root='https://brunokoomson.github.io/Church-Connect/'
const manifest=JSON.parse(read('manifest.webmanifest','utf8'))
for(const item of manifest.icons){
 const png=read(item.src)
 assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),item.sizes)
}
const events={},store=new Map()
let notice,target
const cache={async addAll(requests){
 for(const r of requests)store.set(r.url,read(r.url.slice(root.length),'utf8'))
}}
const self={registration:{scope:root,showNotification:(title,params)=>notice=params},
 clients:{claim(){},matchAll:()=>[],openWindow:path=>target=path},
 addEventListener:(n,fn)=>events[n]=fn,skipWaiting(){}}
runInNewContext(read('sw.js','utf8'),{self,URL,Request,caches:{open:()=>cache,keys:()=>[],match:r=>store.get(r.url||r)},fetch:async()=>{throw Error('offline')}})
let work
const waitUntil=p=>work=p
for(const name of ['install','activate']){events[name]({waitUntil});await work}
for(const file of ['index.html','community.html','admin.html','']){
 events.fetch({request:{url:root+file,method:'GET',mode:'navigate'},respondWith:waitUntil})
 assert.match(await work,/Offline reading/)
}
for(const url of ['https://example.supabase.co/rest/v1/rpc/church_connect_feed',root+'accounts.js?code=example',root+'../other']){
 events.fetch({request:{url,method:'GET'},respondWith:()=>assert.fail()})
}
events.push({data:{json:()=>({kind:'Reminder',body:'private'})},waitUntil})
assert.match(notice.body,/event/);assert.ok(!notice.body.includes('private'))
events.notificationclick({notification:{close(){}},waitUntil});await work
assert.equal(target,root+'community.html#Notifications')
console.log('PASS: icon sizes, cache assets, dropped connection, scoped fetch, private push preview and inbox link')
