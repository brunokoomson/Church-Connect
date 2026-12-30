import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const {notifications}=runInNewContext(readFileSync('content.js','utf8')+'\nMSCI')
const now=Date.parse('2030-06-01T10:00Z'),hour=3600000
const prefs={News:true,Activities:true,Devotions:true,Sermons:true,Notifications:true,hours:24}
const post=(kind,details={})=>({id:kind,kind,details,stage:'published',changed:new Date(now-hour).toISOString()})
const event=post('Activities',{date:'2030-06-02T10:00:00Z',end:'2030-06-02T11:00:00Z'})
const posts=[event,post('News'),post('Sermons'),post('Notifications'),post('Devotions',{publishAt:'2030-06-01T07:00'})]
assert.equal(notifications(posts,prefs,now).length,5)
assert.equal(notifications([event,event],prefs,now).length,1)
assert.ok(notifications([event],prefs,now)[0].reminder)
assert.ok(!notifications([event],prefs,now-1)[0].reminder)
assert.equal(notifications([event],prefs,now+24*hour).length,0)
assert.equal(notifications([event],prefs,now+25*hour).length,0)
assert.equal(notifications([event],{...prefs,Activities:false,hours:1},now).length,0)
assert.equal(notifications([event],{...prefs,Activities:false,hours:48},now).length,1)
assert.equal(notifications([event],{...prefs,Activities:false,hours:0},now+23*hour).length,0)
assert.equal(notifications(posts,{...prefs,News:false,Sermons:false},now).length,3)
assert.equal(notifications([post('News',{publishAt:'2030-06-01T11:01'})],prefs,now).length,0)
assert.equal(notifications([{...event,stage:'draft'},post('Settings')],prefs,now).length,0)
assert.equal(notifications(posts,prefs,now+31*24*hour).length,0)
console.log('PASS: inbox categories, duplicate prevention, release boundaries, preferences and reminders')
