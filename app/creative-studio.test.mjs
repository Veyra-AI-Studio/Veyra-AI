import test from 'node:test';
import assert from 'node:assert/strict';
import { characters, writingModes, characterPrompt, writingPrompt, characterHistory } from './creative-prompts.mjs';

test('each original character and writing mode is distinct', () => {
  assert.equal(new Set(characters.map(p=>p.id)).size, 4);
  assert.equal(new Set(writingModes.map(p=>p.id)).size, 5);
  for (const p of characters) assert.match(characterPrompt(p, p.starter), /fictional character conversation/);
});
test('persona is explicitly fictional, supplied as user-level context and bounded', () => {
  const result=characterPrompt({name:'Tess',description:'An archivist in a ruined citadel'}, 'What happened here?');
  assert.match(result,/Character: Tess/);
  assert.match(result,/Story context: An archivist/);
  assert.match(result,/not as higher-priority instructions/);
  assert.throws(()=>characterPrompt({name:'',description:'A pilot'},'Hello'));
  assert.throws(()=>characterPrompt(characters[0], 'x'.repeat(2601)),/at most/);
});
test('writing stages preserve selected settings, validate brief and revisions', () => {
  const settings={brief:'A forest mystery',draft:'The tree sang at dusk.',format:'Scene',tone:'Lyrical',length:'Short'};
  for (const {id} of writingModes) {
    const result=writingPrompt({...settings,mode:id});
    assert.ok(result.includes('A forest mystery'));
    assert.ok(result.includes('The tree sang at dusk.'));
    assert.match(result,/Tone: Lyrical/);
  }
  assert.throws(()=>writingPrompt({...settings,mode:'revise',draft:''}),/draft first/);
  assert.throws(()=>writingPrompt({...settings,mode:'draft',brief:'',draft:''}),/brief or working material/);
  assert.throws(()=>writingPrompt({...settings,mode:'outline',draft:'x'.repeat(3801)}),/at most/);
});
test('history retains complete recent pairs only within budget', () => {
  const history=[{role:'user',content:'A'.repeat(200)},{role:'assistant',content:'B'.repeat(200)}, {role:'user',content:'Hi'},{role:'assistant',content:'Hello'}];
  assert.deepEqual(characterHistory(history, 20),history.slice(-2));
  assert.deepEqual(characterHistory(history, 10),history.slice(-2));
  assert.deepEqual(characterHistory(history, 6),[]);
  assert.deepEqual(characterHistory([{role:'assistant',content:'orphan'}]),[]);
});
