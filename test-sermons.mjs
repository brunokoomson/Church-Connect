import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const read=f=>readFileSync(f,'utf8')
const {videoId}=runInNewContext(read('content.js')+'\nChurchConnect',{URL})
const id='abC123_-xyz'
for(const base of ['youtu.be/','www.youtube.com/watch?v=','youtube.com/live/','m.youtube.com/shorts/','www.youtube-nocookie.com/embed/']){
  assert.equal(videoId('https://'+base+id+(base.endsWith('=')?'&list=one':'?si=test')),id)
}
for(const url of ['','http://youtu.be/'+id,'https://www.youtube.com/playlist?list='+id,'https://youtu.be/abc','https://youtube.com.evil.invalid/watch?v='+id,'https://youtube.com/@church','https://www.youtube.com/watch?v='+id+'4']){
  assert.equal(videoId(url),'')
}
for(const script of read('community.html').matchAll(/<script>([\s\S]+?)<\/script>/g))new Function(script[1])
console.log('PASS: sermon links and community script syntax')
