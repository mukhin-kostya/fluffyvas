import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
test('production packaging rejects absent, insecure, compound and placeholder service origins before creating an artifact',()=>{
 for(const origin of ['', 'http://service.test', 'https://example.com','https://service.invalid','https://service.test','https://real-domain.dev/path','https://u:p@real-domain.dev']){
 const child=spawnSync(process.execPath,['--input-type=module','-e',"import {serviceEndpoint} from './scripts/service-origin.mjs';try{serviceEndpoint(process.env.SERVICE_ORIGIN);process.exit(2)}catch{process.exit(0)}"],{env:{...process.env,SERVICE_ORIGIN:origin},stdio:'pipe'});assert.equal(child.status,0);
 }
});
