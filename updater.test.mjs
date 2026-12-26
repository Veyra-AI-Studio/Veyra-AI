import test from 'node:test'
import assert from 'node:assert/strict'
import {newer,updater} from './updater.mjs'
test('stable numeric versions only',()=>{
  assert.ok(newer('v1.10.0','1.9.9'))
  assert.ok(newer('v1.8.0','1.8.0-beta.2'))
  assert.ok(!newer('v1.7.9','1.8.0-beta.2'))
  assert.ok(!newer('v1.8.0-beta.3','1.8.0-beta.2'))
  assert.ok(!newer('v1.8.0','invalid'))
  for(const tag of ['v1.0.0','v0.9.0','v2.0.0-beta','main']) assert.ok(!newer(tag,'1.0.0'))
})
test('only the reviewed release can trigger a single pinned deployment',async()=>{
  let count=0,sha='a'.repeat(40)
  const tag='v99.0.0'
  const request=async(url,options)=>{
    if(options.method!=='POST') assert.ok(url.startsWith('https://api.github.com/repos/Veyra-AI-Studio/Veyra-AI/'))
    if(options.method==='POST'){
      assert.equal(url.searchParams.get('ref'),sha)
      assert.equal(options.redirect,'error')
      count++
    }
    return Response.json({tag_name:tag,sha})
  }
  const service=updater({RENDER_DEPLOY_HOOK_URL:'https://api.render.com/deploy/srv-demo?key=test'},request)
  const first=await service.check()
  assert.equal(count,0)
  sha='b'.repeat(40)
  assert.equal(await service.apply(tag,first.sha),false)
  assert.equal(await updater({},request).apply(tag,sha),false)
  assert.ok(await service.apply(tag,sha))
  assert.equal(await service.apply(tag,sha),false)
  assert.equal(count,1)
})
