import { test,expect } from '../fixtures/extension.js';
test('failed local Leave remains locked and explicit repeated Leave purges authority without losing installation identity',async({page,extensionId})=>{
 await page.goto(`chrome-extension://${extensionId}/harness/room.html`);expect(await page.evaluate(()=>globalThis.__fvRoomTest.leaveFailureProbe())).toEqual({firstFailed:true,retainedAfterFailure:true,locked:true,purgedAfterRetry:true,identityKept:true});
});
