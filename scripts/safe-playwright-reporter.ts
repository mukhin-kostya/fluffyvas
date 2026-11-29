import type { Reporter,TestCase,TestResult,FullConfig,FullResult } from '@playwright/test/reporter';
import path from 'node:path';
import { rmSync } from 'node:fs';
export default class SafeReporter implements Reporter {
 private passed=0;private failed=0;private skipped=0;private outputs:string[]=[];
 onBegin(config:FullConfig){this.outputs=config.projects.map(p=>p.outputDir);}
 onTestEnd(_test:TestCase,result:TestResult){for(const error of result.errors){const fixed=['LEGACY_SOURCE_UNAVAILABLE','LEGACY_TREE_CHANGED','LEGACY_BUILD_FAILED'].find(code=>error.message?.includes(code));if(fixed)process.stdout.write(fixed+'\n');const location=error.stack?.match(/tests\/([a-zA-Z0-9_./-]+):(\d+):(\d+)/);if(location)process.stdout.write(`FAILURE_LOCATION_${location[1]}_${location[2]}\n`);}if(result.status==='passed')this.passed++;else if(result.status==='skipped')this.skipped++;else this.failed++;process.stdout.write(`CASE_${path.basename(_test.location.file).replace(/[^a-zA-Z0-9.-]/g,'')}_${_test.location.line}_${result.status==='passed'?'PASSED':result.status==='skipped'?'SKIPPED':'FAILED'}\n`);}
 onStdOut(chunk:string|Buffer){try{const value=JSON.parse(chunk.toString());if(value&&Object.getPrototypeOf(value)===Object.prototype&&Object.entries(value).every(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(k)&&(typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))))process.stdout.write(JSON.stringify(value)+'\n');}catch{}}
 onError(){process.stdout.write('BROWSER_TEST_RUNNER_FAILED\n');}
 onEnd(result:FullResult){for(const directory of this.outputs)rmSync(directory,{recursive:true,force:true});process.stdout.write(JSON.stringify({passed:this.passed,failed:this.failed,skipped:this.skipped,status:result.status})+'\n');}
 printsToStdio(){return true;}
}
