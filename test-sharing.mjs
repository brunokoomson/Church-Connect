import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const {shareData,sharedItem,shareKey,occurrences}=runInNewContext(readFileSync('content.js','utf8')+'\nChurchConnect',{URL,URLSearchParams})
const id='12345678-1234-4567-890a-b123456789ab'
const details={title:'Private title',body:'Secret notes',prayer:'Private prayer',date:'2030-01-01T10:00:00Z',weeks:2,venue:'Private venue',audience:'members'}
for(const kind of ['Devotions','Activities','Sermons']){
 const item={id,kind,details}
 const share=shareData(item)
 assert.doesNotMatch(JSON.stringify(share),/Private|Secret/)
 const key=shareKey(new URL(share.url).search)
 assert.equal(sharedItem([item],key).id,id)
 assert.equal(sharedItem([],key),undefined)
}
const event={id,kind:'Activities',details:{...details,title:'Sunday worship',venue:'Church hall',audience:'public'}}
const second=occurrences(event)[1]
const share=shareData(second)
assert.match(share.text,/Sunday worship/)
assert.match(share.text,/Church hall/)
assert.equal(sharedItem([event],shareKey(new URL(share.url).search)).details.date,second.details.date)
assert.equal(sharedItem([event],id+'.8'),undefined)
assert.equal(shareKey('?share=https://example.org'),'')
assert.equal(shareData({id,kind:'Settings'}),null)
console.log('PASS: member privacy, public events, specific dates and restricted links')
