import assert from 'node:assert/strict'
import {findChats} from '../app/chat-search.ts'
const chats=[{title:'Planning',turns:[{content:'When?',role:'user'},{content:'Friday',role:'assistant',saved:true}]}]
assert.equal(findChats(chats,'plan','All').length,1)
assert.equal(findChats(chats,'plan','Replies').length,0)
assert.equal(findChats(chats,'when','Saved').length,0)
assert.equal(findChats(chats,'Friday','Questions').length,0)
assert.match(findChats(chats,' FRIDAY ','Saved')[0].preview,/Friday/)
assert.equal(findChats(chats,'','All').length,1)
console.log('Chat search checks passed')
