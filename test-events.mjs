import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const events=runInNewContext(readFileSync('content.js','utf8')+'\nChurchConnect',{TextEncoder})
const service={kind:'Activities',id:'abc',details:{
  title:'Sunday worship',venue:'Church, Hall',address:'London',weeks:'3',
  body:'Peace; hope\n'+'🙏'.repeat(75),date:events.londonISO('2030-03-24T10:00'),end:events.londonISO('2030-03-24T11:30')
}}
const dates=events.occurrences(service)
assert.equal(dates[0].details.date,'2030-03-24T10:00:00.000Z')
assert.equal(dates[1].details.date,'2030-03-31T09:00:00.000Z')
assert.equal(events.upcoming([service],Date.parse('2030-03-24T11:31Z')).length,2)
assert.equal(events.upcoming([service],Date.parse('2031-01-01T00:00Z')).length,0)
assert.throws(()=>events.londonISO('2030-03-31T01:30'))
assert.throws(()=>events.londonISO('2030-10-27T01:30'))
assert.throws(()=>events.occurrences({...service,details:{...service.details,end:service.details.date}}))
const single={...service,details:{...service.details,weeks:'1'}}
assert.equal(events.upcoming([single],Date.parse('2030-03-01')).length,1)
assert.match(events.summary(single),/10:00 – 11:30 London/)
console.log('PASS: one-off events, service times, UK time changes and end validation')
