// Only counters and numeric aggregate observations may leave test processes.
export default async function* report(source) {
 let passed=0,failed=0,skipped=0;
 for await(const event of source){
  if(event.type==='test:pass'){if(event.data.skip)skipped++;else passed++;}
  if(event.type==='test:fail'){failed++;const file=event.data.file?.split('/').at(-1);if(file&&/^[a-zA-Z0-9.-]+$/.test(file))yield `FAILURE_LOCATION_${file}_${event.data.line ?? 0}\n`;}
  if(event.type==='test:stdout'){
   try{const value=JSON.parse(event.data.message);if(value&&Object.getPrototypeOf(value)===Object.prototype&&Object.entries(value).every(([key,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(key)&&(typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))))yield JSON.stringify(value)+'\n';}catch{}
  }
 }
 yield JSON.stringify({passed,failed,skipped})+'\n';
}
