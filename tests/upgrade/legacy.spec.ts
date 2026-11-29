import { test,expect } from '@playwright/test';
import { cp,rm } from 'node:fs/promises';
import path from 'node:path';
import { legacyExtension } from '../fixtures/legacy-extension.js';
import { launchExtension } from '../fixtures/extension.js';
import { browserRoomService } from '../fixtures/room-service.js';
for(const mode of ['active','pending'] as const)test(`same-path native extension reload purges ${mode} legacy authority and old offscreen ownership`,async()=>{
 test.setTimeout(60000);const legacy=await legacyExtension(),extension=await launchExtension(true,legacy.extension),service=await browserRoomService(new Set([extension.extensionId]));
 try{
  const popup=await extension.context.newPage();await popup.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);
  await expect(popup.getByRole('status')).toHaveText('Not connected');
  await popup.evaluate(async mode=>{
   if(!await chrome.offscreen.hasDocument())await chrome.offscreen.createDocument({url:'offscreen/index.html',reasons:[chrome.offscreen.Reason.WEB_RTC],justification:'Synthetic legacy upgrade ownership test'});
   const algorithm:EcKeyGenParams={name:'ECDSA',namedCurve:'P-256'},cert=await RTCPeerConnection.generateCertificate(algorithm);
   const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('fluffyvas-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('FIXTURE_DATABASE_FAILED'));});
   await new Promise<void>((resolve,reject)=>{const tx=db.transaction('records','readwrite'),s=tx.objectStore('records');s.put({installationId:'A'.repeat(22)},'installation');s.put({synthetic:mode},'session');s.put({localCertificate:cert},'sessionKey');s.put([{synthetic:true}],'replayMarkers');s.put({sentinel:true},'unrelated');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(new Error('FIXTURE_SEED_FAILED'));});db.close();
   await chrome.storage.local.set({preferences:{position:{x:0.3,y:0.7},color:5},upgradeSentinel:true});
  },mode);
  expect(await popup.evaluate(async()=>(await chrome.runtime.getContexts({contextTypes:[chrome.runtime.ContextType.OFFSCREEN_DOCUMENT]})).length)).toBe(1);
  await rm(legacy.extension,{recursive:true,force:true});await cp(path.resolve('.test-build/extension'),legacy.extension,{recursive:true});
  // Reload the installed unpacked package explicitly; restart alone may retain Chrome's old worker code cache.
  await popup.evaluate(()=>chrome.runtime.reload()).catch(()=>{});
  await new Promise(resolve=>setTimeout(resolve,250));
  await extension.restart();
  const current=await extension.context.newPage();await current.goto(`chrome-extension://${extension.extensionId}/popup/index.html`);await expect(current.getByRole('button',{name:'Create invitation',exact:true})).toBeVisible();expect(await current.evaluate(()=>chrome.runtime.id)===extension.extensionId).toBe(true);await expect(current.getByRole('status')).toHaveText('Not connected');
  await current.evaluate(()=>new Promise<void>((resolve,reject)=>{const port=chrome.runtime.connect({name:'fluffyvas-v2'});const timer=setTimeout(()=>{port.disconnect();reject(new Error('FIXTURE_MIGRATION_NOT_READY'));},5000);port.onMessage.addListener(message=>{if(message.type!=='runtime.result')return;if(message.payload.requestType==='runtime.open'&&message.payload.outcome.ok){port.postMessage({v:2,type:'view.read',channelId:message.channelId,messageNo:2,replyTo:null,payload:{}});}else if(message.payload.requestType==='view.read'){clearTimeout(timer);port.disconnect();message.payload.outcome.ok?resolve():reject(new Error('FIXTURE_MIGRATION_NOT_READY'));}});port.postMessage({v:2,type:'runtime.open',channelId:null,messageNo:1,replyTo:null,payload:{kind:'popup'}});}));
  const result=await current.evaluate(async()=>{
   const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('fluffyvas-v1',2);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('FIXTURE_DATABASE_FAILED'));});
   const rows=await new Promise<Record<string,unknown>>((resolve,reject)=>{const tx=db.transaction('records','readonly'),s=tx.objectStore('records'),value:Record<string,unknown>={};for(const key of ['session','sessionKey','replayMarkers','installation','migration','member','pendingAdmission','unrelated']){const r=s.get(key);r.onsuccess=()=>value[key]=r.result;}tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(new Error('FIXTURE_READ_FAILED'));});db.close();
   const local=await chrome.storage.local.get(['preferences','upgradeSentinel']),prefs=local.preferences as {color:number;position:{x:number;y:number}}|undefined;return {purged:['session','sessionKey','replayMarkers','member','pendingAdmission'].every(k=>rows[k]==null),identity:(rows.installation as {v:number;id:string})?.v===2&&(rows.installation as {id:string})?.id==='A'.repeat(22),migration:(rows.migration as {version:number;complete:boolean})?.version===2&&(rows.migration as {complete:boolean})?.complete===true,sentinel:JSON.stringify(rows.unrelated)===JSON.stringify({sentinel:true})&&local.upgradeSentinel===true,preferences:prefs?.color===5&&prefs?.position?.x===0.3&&prefs?.position?.y===0.7,offscreen:(await chrome.runtime.getContexts({contextTypes:[chrome.runtime.ContextType.OFFSCREEN_DOCUMENT]})).length};
  });expect(result).toEqual({purged:true,identity:true,migration:true,sentinel:true,preferences:true,offscreen:0});
  expect(service.store.rooms().length===0&&service.store.prepares().length===0).toBe(true);await expect(current.getByText('Create a private invitation and send it to one person.',{exact:false})).toBeVisible();
 }finally{await extension.close();await service.close();await legacy.cleanup();}
});
