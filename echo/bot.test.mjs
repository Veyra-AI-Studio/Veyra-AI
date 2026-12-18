import test from 'node:test'
import assert from 'node:assert/strict'
import {command,handler} from './bot.mjs'
test('guild scope, private coding reply, length and cooldown',async()=>{
  assert.equal(command.toJSON().name,'echo')
  let result,body,flags
  const run=handler({DISCORD_GUILD_ID:'1'},async (_,opts)=>{
    body=JSON.parse(opts.body)
    return {ok:true,json:async()=>({choices:[{message:{content:'x'.repeat(3000)}}]})}
  })
  const i={isChatInputCommand:()=>true,commandName:'echo',user:{id:'u'},options:{getBoolean:()=>true,getString:()=>'test'},
    deferReply:async o=>flags=o.flags,editReply:async o=>result=o,reply:async o=>result=o}
  await run(i)
  assert.equal(body,undefined)
  i.guildId='1'
  await run(i)
  assert.equal(flags,64)
  assert.match(body.messages[0].content,/code/)
  assert.ok(result.content.length<=2000)
  assert.deepEqual(result.allowedMentions.parse,[])
  await run(i)
  assert.match(result.content,/seconds/)
})
