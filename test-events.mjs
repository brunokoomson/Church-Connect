import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const events=runInNewContext(readFileSync('content.js','utf8')+'\nMSCI',{TextEncoder})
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
const file=events.calendar(dates[1])
for(const line of file.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75)
assert.ok(file.includes('DTSTART:20300331T090000Z\r\nDTEND:20300331T103000Z'))
assert.ok(file.includes('LOCATION:Church\\, Hall\\, London'))
assert.ok(file.replaceAll('\r\n ','').includes('Peace\\; hope\\n'+'🙏'.repeat(75)))
console.log('PASS: recurrence, UK time changes, end validation, calendar times, escaping and folding')
