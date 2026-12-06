import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'vite';
import { chromium } from 'playwright';

// Compile the exact historical production implementation, not a reimplementation.
const baseline = 'c3ca6d1ace4fa58a0a9feba8fb2e4f471463834e';
const head = process.env.GITHUB_HEAD_SHA || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dir = await mkdtemp(join(process.cwd(),'scripts','.dialogue-bench-'));
const samples = 200;
try {
  for (const name of ['dialogue.ts','dialogue-rendering.ts']) {
    const source=execFileSync('git',['show',baseline+':src/lib/'+name],{encoding:'utf8'});
    await writeFile(join(dir,name),source);
  }
  await writeFile(join(dir,'entry.ts'),[
    "import { decorateDialogue as before } from './dialogue-rendering';",
    "import { decorateDialogue as after } from '../../src/lib/dialogue-rendering';",
    "import { dialogueRanges } from './dialogue';",
    "import { detectSpeech } from '../../src/lib/smart-dialogue';",
    "export { before, after, dialogueRanges, detectSpeech };"
  ].join('\n'));
  const output=await build({configFile:false,logLevel:'error',build:{write:false,minify:'esbuild',lib:{entry:join(dir,'entry.ts'),name:'DialogueBench',formats:['iife']}}});
  const chunk=(Array.isArray(output)?output:[output]).flatMap(item=>item.output).find(item=>item.type==='chunk');
  if(!chunk)throw Error('Missing benchmark bundle');
  const browser=await chromium.launch({headless:true});
  const report={baseline,head,chromium:browser.version(),samples,metric:'formatter plus forced browser layout; no download, parsing or full navigation',results:[]};
  try {
    for(const device of [{name:'desktop',width:1366,height:768,throttle:1},{name:'mobile-simulated',width:390,height:844,throttle:4}]) {
      const context=await browser.newContext({viewport:{width:device.width,height:device.height}});
      const page=await context.newPage();
      await page.goto('about:blank');
      await page.addScriptTag({content:chunk.code});
      const cdp=await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:device.throttle});
      for(const fixture of [{name:'short',count:40},{name:'representative',count:200},{name:'long',count:800},{name:'unquoted',count:200}]) {
        const result=await page.evaluate(({fixture,samples,width})=>{
          const b=window.DialogueBench;
          const narration=['The rain fell steadily as she walked towards the station.','He considered the long journey and watched the distant lights.','The empty room was quiet except for the clock on the wall.','I remembered the long road and looked towards the dark horizon.'];
          const mixed=['She said, “Wait here, please.” He turned towards the door.','– Are you ready to leave now?','– Yes, we should go before the rain returns.','Mira: We need to take the other path.','Jon: I agree with your plan.','Please wait here, she whispered.','Are you leaving already?','Yes, I have no other choice.'];
          const unquoted=mixed.slice(1);
          const lines=Array.from({length:fixture.count},(_,i)=>i%2===0?narration[(i/2|0)%narration.length]:(fixture.name==='unquoted'?unquoted:mixed)[(i/2|0)%(fixture.name==='unquoted'?unquoted.length:mixed.length)]);
          const markup='<html><head><style>body{font:18px/1.65 Georgia,serif;margin:12px}p{margin:1em 0}span[data-taiyou-dialogue]{display:inline;color:#795025;font-style:italic}</style></head><body>'+lines.map(line=>'<p>'+line+'</p>').join('')+'</body></html>';
          const modes=['before','quotes','smart'];
          const out=Object.fromEntries(modes.map(mode=>[mode,{layout:[],classification:[],spans:null}]));
          function measure(mode,save){
            const frame=document.createElement('iframe');
            frame.style.cssText='width:'+Math.min(width-20,850)+'px;height:500px;border:0;display:block';
            document.body.appendChild(frame);
            try{
              const doc=frame.contentDocument;doc.open();doc.write(markup);doc.close();
              const initial=doc.body.textContent;
              // Force equivalent baseline layout before timing decorator + relayout.
              void doc.body.offsetHeight;
              const start=performance.now();
              if(mode==='before')b.before(doc);else b.after(doc,mode,'balanced');
              void doc.body.offsetHeight;
              const elapsed=performance.now()-start;
              const count=doc.querySelectorAll('[data-taiyou-dialogue]').length;
              if(doc.body.textContent!==initial)throw Error('Benchmark altered chapter text');
              const classifierStart=performance.now();
              if(mode==='before'||mode==='quotes')b.dialogueRanges(lines);
              else b.detectSpeech(lines.map(text=>({text})),mode,'balanced');
              const classifier=performance.now()-classifierStart;
              if(save){out[mode].layout.push(elapsed);out[mode].classification.push(classifier);out[mode].spans=count;}
            }finally{frame.remove();}
          }
          // Interleave and rotate modes to avoid assigning warm-up or GC drift to one mode.
          for(let i=0;i<10;i++)for(const mode of modes)measure(mode,false);
          for(let i=0;i<samples;i++){
            for(let j=0;j<modes.length;j++)measure(modes[(j+i)%modes.length],true);
          }
          if(out.before.spans!==out.quotes.spans)throw Error('Quote-only span count differs from baseline');
          function stats(values){
            const sorted=values.slice().sort((a,b)=>a-b);
            const q=p=>sorted[Math.ceil(p*sorted.length)-1];
            return {p50:q(.5),p95:q(.95),p99:q(.99),max:sorted.at(-1)};
          }
          return {fixture:fixture.name,words:lines.join(' ').split(/\s+/).length,paragraphs:lines.length,modes:Object.fromEntries(modes.map(mode=>[mode,{...out[mode],layoutStats:stats(out[mode].layout),classificationStats:stats(out[mode].classification)}]))};
        },{fixture,samples,width:device.width});
        report.results.push({device,...result});
        console.log('DIALOGUE_PERF '+JSON.stringify({device:device.name,fixture:result.fixture,words:result.words,modes:Object.fromEntries(Object.entries(result.modes).map(([mode,value])=>[mode,{layout:value.layoutStats,classification:value.classificationStats,spans:value.spans}]))}));
      }
      await context.close();
    }
  }finally{await browser.close();}
  await mkdir('artifacts',{recursive:true});
  await writeFile('artifacts/dialogue-performance.json',JSON.stringify(report,null,2));
}finally{await rm(dir,{recursive:true,force:true});}
