import { test,expect } from '@playwright/test';
import { pairedUi } from '../fixtures/paired-ui.js';
for(const role of ['owner','guest'] as const)test(`${role} offline Leave clears local authority without claiming remote deletion`,async()=>{
 const pair=await pairedUi();try{pair.service.networkDown();const popup=role==='owner'?pair.ownerPopup:pair.guestPopup;await popup.getByRole('button',{name:'Leave session',exact:true}).click();await expect(popup.getByRole('status')).toHaveText('Not connected');await expect(popup.locator('#leave-help')).toContainText('Service deletion is unconfirmed');
 const clear=await popup.evaluate(async()=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('fluffyvas-v1',2);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('FIXTURE_DATABASE_FAILED'));});const result=await new Promise<boolean>((resolve,reject)=>{const tx=db.transaction('records','readonly'),s=tx.objectStore('records');let empty=true;for(const key of ['member','pendingAdmission']){const r=s.get(key);r.onsuccess=()=>{empty&&=r.result==null;};}tx.oncomplete=()=>resolve(empty);tx.onabort=()=>reject(new Error('FIXTURE_READ_FAILED'));});db.close();return result;});expect(clear).toBe(true);expect(pair.service.store.rooms().length).toBe(1);
 }finally{await pair.close();}
});
