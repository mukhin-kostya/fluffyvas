import test from 'node:test';
import assert from 'node:assert/strict';
import { PreferenceStore } from '../../src/background/preferences.js';
import { commitPreferences } from '../../src/background/preference-commands.js';
import { TestPort } from '../fixtures/runtime-ports.js';
import type { LocalContext } from '../../src/background/runtime-router.js';
test('shell cannot write color and a retired local view cannot finish a preference write',async()=>{
 let stored:unknown,authorized=true,release!:()=>void;
 const wait=new Promise<void>(resolve=>release=resolve),store=new PreferenceStore({async read(){await wait;return stored;},async write(value){stored=value;}});
 const context:LocalContext={kind:'shell',channelId:'A'.repeat(22),port:new TestPort(),tabId:1,frameId:0,documentId:'doc',active:true};
 await assert.rejects(commitPreferences(context,{target:'color',color:7},store,()=>true,()=>true,()=>{}));
 const work=commitPreferences(context,{target:'position',position:{x:0.2,y:0.4}},store,()=>authorized,()=>true,()=>{});
 authorized=false;release();await assert.rejects(work);assert.equal(stored,undefined);
});
