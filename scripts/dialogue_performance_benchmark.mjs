import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { cpus, totalmem } from 'node:os';
import { build } from 'vite';
import { chromium } from 'playwright';

const revisions = {
  production: '03e3c9d1d55f32582cef77f1723cc867b57054f7',
  previous: 'b92cad7c01c4d115e1c00dce48bdf656c6928302',
  latest: '50043c3ce8e2ddded7abc74d87c508a8657fb19b'
};
const head = process.env.GITHUB_HEAD_SHA || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const deviceName = process.env.DIALOGUE_DEVICE || 'desktop';
const repetition = Number(process.env.DIALOGUE_REPEAT || 1);
const samples = Number(process.env.DIALOGUE_SAMPLES || 1000);
if (!['desktop','mobile-simulated'].includes(deviceName) || ![1,2].includes(repetition) || !Number.isInteger(samples) || samples < 1 || samples > 2000) throw Error('Invalid benchmark configuration');
const device = deviceName === 'desktop' ? {name:deviceName,width:1366,height:768,throttle:1} : {name:deviceName,width:390,height:844,throttle:4};
const dir = await mkdtemp(join(process.cwd(),'scripts','.dialogue-bench-'));
try {
  for (const [name,sha] of Object.entries(revisions)) {
    await mkdir(join(dir,name));
    for (const file of ['dialogue.ts','dialogue-rendering.ts',...(name==='production'?[]:['smart-dialogue.ts'])]) {
      await writeFile(join(dir,name,file),execFileSync('git',['show',sha+':src/lib/'+file],{encoding:'utf8'}));
    }
  }
  // Enforce exact production implementation, not an approximate fast path.
  for (const [current,original] of [['dialogue-quote-rendering.ts','dialogue-rendering.ts'],['dialogue.ts','dialogue.ts']]) {
    const bytes = await readFile(join(process.cwd(),'src/lib',current));
    const expected = execFileSync('git',['show',revisions.production+':src/lib/'+original]);
    if (!bytes.equals(expected)) throw Error('Production quote path changed: '+current);
  }
  await writeFile(join(dir,'entry.ts'),[
    "import {decorateDialogue as production} from './production/dialogue-rendering';",
    "import {decorateDialogue as previous} from './previous/dialogue-rendering';",
    "import {decorateDialogue as latest} from './latest/dialogue-rendering';",
    "import {decorateDialogue as candidate} from '../../src/lib/dialogue-rendering';",
    "import {dialogueRanges} from './production/dialogue';",
    "import {detectSpeech as previousClassify} from './previous/smart-dialogue';",
    "import {detectSpeech as latestClassify} from './latest/smart-dialogue';",
    "import {detectSpeech as candidateClassify} from '../../src/lib/smart-dialogue';",
    "export {production,previous,latest,candidate,dialogueRanges,previousClassify,latestClassify,candidateClassify};"
  ].join('\n'));
  const output=await build({configFile:false,logLevel:'error',build:{write:false,minify:'esbuild',lib:{entry:join(dir,'entry.ts'),name:'DialogueBench',formats:['iife']}}});
  const chunk=(Array.isArray(output)?output:[output]).flatMap(item=>item.output).find(item=>item.type==='chunk');
  if(!chunk)throw Error('Missing benchmark bundle');
  // Bound the lifetime of each renderer heap and allow the browser event
  // loop to process detached iframe cleanup between groups of trials.
  // Never force GC, trim outliers, or silently reduce the requested samples.
  const batchSize=100;
  const report={revisions,head,chromium:null,runner:{cpu:cpus()[0]?.model,cores:cpus().length,memory:totalmem()},device,repetition,samples,batchSize,metric:'decoration including classification; subsequent forced layout; independent classifier; no full navigation',results:[],complete:false};
  await mkdir('artifacts',{recursive:true});
  const reportPath=join('artifacts','dialogue-performance-'+deviceName+'-'+repetition+'.json');
  const persist=()=>writeFile(reportPath,JSON.stringify(report,null,2));
  function stats(values){
    const sorted=values.slice().sort((a,b)=>a-b);
    const q=p=>sorted[Math.ceil(p*sorted.length)-1];
    return {p50:q(.5),p95:q(.95),p99:q(.99),max:sorted.at(-1)};
  }
  await persist();
  try {
    for(const fixture of [{name:'short',count:40},{name:'representative',count:200},{name:'long',count:800},{name:'unquoted',count:200}]) {
      const aggregate={fixture:fixture.name,words:0,paragraphs:fixture.count,modes:{},batches:[]};
      report.results.push(aggregate);
      for(let offset=0;offset<samples;offset+=batchSize){
      const count=Math.min(batchSize,samples-offset);
      const browser=await chromium.launch({headless:true});
      report.chromium=browser.version();
      try {
        const context=await browser.newContext({viewport:{width:device.width,height:device.height}});
        const page=await context.newPage();
        await page.goto('about:blank');
        await page.addScriptTag({content:chunk.code});
        const cdp=await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:device.throttle});
        const result=await page.evaluate(async ({fixture,samples,width,repetition,offset})=>{
          const b=window.DialogueBench;
          const narration=['The rain fell steadily as she walked towards the station.','He considered the long journey and watched the distant lights.','The empty room was quiet except for the clock on the wall.','I remembered the long road and looked towards the dark horizon.'];
          const mixed=['She said, “Wait here, please.” He turned towards the door.','– Are you ready to leave now?','– Yes, we should go before the rain returns.','Mira: We need to take the other path.','Jon: I agree with your plan.','Please wait here, she whispered.','Are you leaving already?','Yes, I have no other choice.'];
          const unquoted=mixed.slice(1);
          const lines=Array.from({length:fixture.count},(_,i)=>i%2===0?narration[(i/2|0)%narration.length]:(fixture.name==='unquoted'?unquoted:mixed)[(i/2|0)%(fixture.name==='unquoted'?unquoted.length:mixed.length)]);
          const markup='<html><head><style>body{font:18px/1.65 Georgia,serif;margin:12px}p{margin:1em 0}span[data-taiyou-dialogue]{display:inline;color:#795025;font-style:italic}</style></head><body>'+lines.map(line=>'<p>'+line+'</p>').join('')+'</body></html>';
          const modes=['production','previous-quotes','previous-smart','latest-quotes','latest-smart','candidate-quotes','candidate-smart'];
          const out=Object.fromEntries(modes.map(mode=>[mode,{total:[],decorate:[],layout:[],classification:[],spans:null}]));
          const expected={};
          function measure(mode,save){
            const frame=document.createElement('iframe');
            frame.style.cssText='width:'+Math.min(width-20,850)+'px;height:500px;border:0;display:block';
            document.body.appendChild(frame);
            try{
              const doc=frame.contentDocument;doc.open();doc.write(markup);doc.close();
              const initial=doc.body.textContent;
              void doc.body.offsetHeight;
              const start=performance.now();
              if(mode==='production') b.production(doc);
              else {const [version,policy]=mode.split('-');b[version](doc,policy,'balanced');}
              const decorated=performance.now();
              void doc.body.offsetHeight;
              const end=performance.now();
              const count=doc.querySelectorAll('[data-taiyou-dialogue]').length;
              if(doc.body.textContent!==initial)throw Error('Benchmark altered chapter text');
              if(!(mode in expected)) expected[mode]=doc.body.innerHTML;
              if(save){out[mode].total.push(end-start);out[mode].decorate.push(decorated-start);out[mode].layout.push(end-decorated);out[mode].spans=count;}
            }finally{frame.remove();}
          }
          function order(i){return Array.from({length:modes.length},(_,j)=>modes[(i+repetition+(i%2?modes.length-j:j))%modes.length]);}
          const yieldBrowser=()=>new Promise(resolve=>setTimeout(resolve,0));
          for(let i=0;i<10;i++){
            for(const mode of order(i+offset))measure(mode,false);
            await yieldBrowser();
          }
          for(let i=0;i<samples;i++){
            for(const mode of order(i+offset))measure(mode,true);
            await yieldBrowser();
          }
          if(expected.production!==expected['candidate-quotes'])throw Error('Candidate quote markup differs from production');
          for(const mode of modes.filter(m=>m.endsWith('-quotes')))if(out[mode].spans!==out.production.spans)throw Error('Quote span count differs: '+mode);
          if(expected['latest-smart']!==expected['candidate-smart']||expected['previous-smart']!==expected['candidate-smart'])throw Error('Smart span markup differs across revisions');
          // Separate classifier pass avoids introducing extra allocation
          // between timed DOM trials. Do not subtract unrelated percentiles.
          const blocks=lines.map(text=>({text}));
          for(let i=0;i<samples;i++){
            for(const mode of order(i+offset)){
              const start=performance.now();
              if(mode==='production'||mode.endsWith('-quotes'))b.dialogueRanges(lines);
              else b[mode.split('-')[0]+'Classify'](blocks,'smart','balanced');
              out[mode].classification.push(performance.now()-start);
            }
            await yieldBrowser();
          }
          function stats(values){const sorted=values.slice().sort((a,b)=>a-b);const q=p=>sorted[Math.ceil(p*sorted.length)-1];return {p50:q(.5),p95:q(.95),p99:q(.99),max:sorted.at(-1)};}
          return {fixture:fixture.name,words:lines.join(' ').split(/\s+/).length,paragraphs:lines.length,modes:Object.fromEntries(modes.map(mode=>[mode,{...out[mode],stats:Object.fromEntries(['total','decorate','layout','classification'].map(metric=>[metric,stats(out[mode][metric])])),pairedDelta:stats(out[mode].total.map((t,i)=>t-out.production.total[i]))}]))};
        },{fixture,samples:count,width:device.width,repetition,offset});
        aggregate.words=result.words;
        aggregate.batches.push({offset,samples:count,stats:Object.fromEntries(Object.entries(result.modes).map(([mode,v])=>[mode,v.stats]))});
        for(const [mode,values] of Object.entries(result.modes)){
          const target=aggregate.modes[mode] ||= {total:[],decorate:[],layout:[],classification:[],spans:values.spans};
          if(target.spans!==values.spans)throw Error('Span count changed between batches');
          for(const key of ['total','decorate','layout','classification'])target[key].push(...values[key]);
        }
        for(const value of Object.values(aggregate.modes)){
          value.stats=Object.fromEntries(['total','decorate','layout','classification'].map(key=>[key,stats(value[key])]));
          value.pairedDelta=stats(value.total.map((t,i)=>t-aggregate.modes.production.total[i]));
        }
        await persist();
        console.log('DIALOGUE_BATCH '+JSON.stringify({device:device.name,repetition,fixture:fixture.name,offset,samples:count,completed:offset+count}));
      } finally {await browser.close();}
      }
      if(Object.values(aggregate.modes).some(v=>v.total.length!==samples||v.classification.length!==samples))throw Error('Incomplete benchmark sample count');
      console.log('DIALOGUE_PROFILE '+JSON.stringify({device:device.name,repetition,fixture:aggregate.fixture,words:aggregate.words,samples,modes:Object.fromEntries(Object.entries(aggregate.modes).map(([mode,v])=>[mode,{...v.stats,pairedDelta:v.pairedDelta,spans:v.spans}]))}));
    }
    report.complete=true;
    // Existing release budgets, evaluated for every fixture and both modes.
    // Preserve the completed raw report even if a performance gate fails.
    const budget = deviceName === 'desktop' ? 50 : 100;
    report.performanceGate = { budgetMs: budget, failures: [] };
    for (const fixture of report.results) {
      const baseline = fixture.modes.production.stats.total.p99;
      for (const mode of ['candidate-quotes', 'candidate-smart']) {
        const overhead = fixture.modes[mode].stats.total.p99 - baseline;
        if (!Number.isFinite(overhead) || overhead > budget) {
          report.performanceGate.failures.push({ fixture: fixture.fixture, mode, overhead });
        }
      }
    }
    console.log('DIALOGUE_GATE '+JSON.stringify(report.performanceGate));
    if (report.performanceGate.failures.length) throw Error('Dialogue p99 budget exceeded');
  }finally{await persist();}
}finally{await rm(dir,{recursive:true,force:true});}
