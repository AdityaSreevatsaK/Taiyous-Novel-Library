import { describe, expect, it, vi, afterEach } from 'vitest';
import { detectSpeech, visibleEvidence, readDialogueOverride, writeDialogueOverride } from './smart-dialogue';
const classify = (...text: string[]) => detectSpeech(text.map(text=>({text})));
const kinds = (...text: string[]) => classify(...text).map(spans=>spans.map(s=>s.evidence));
afterEach(()=>vi.unstubAllGlobals());
describe('smart dialogue detection and abstention',()=>{
  it('preserves quote-only defaults and distinguishes all mode thresholds',()=>{
    expect(visibleEvidence('off','aggressive')).toEqual([]);
    expect(visibleEvidence('quotes','aggressive')).toEqual(['quote']);
    expect(visibleEvidence('structure','aggressive')).toEqual(['quote','structure']);
    expect(visibleEvidence('smart','conservative')).toEqual(['quote','structure','conservative']);
    expect(visibleEvidence('smart','balanced')).toEqual(['quote','structure','conservative','balanced']);
    expect(visibleEvidence('smart','aggressive')).toHaveLength(5);
  });
  it('recognises recurring dash turns and speaker labels but not system metadata',()=>{
    expect(kinds('– Are you ready?','– Yes.','He ran.')).toEqual([['structure'],['structure'],[]]);
    expect(kinds('Alex: We must leave.','Sarah: Wait.','Level: 42','Quest: Find the key.')).toEqual([['structure'],['structure'],[],[]]);
    expect(kinds('- Apples.','- Pears.','He walked home.')).toEqual([[],[],[]]);
    expect(detectSpeech([{text:'– Apples.',listItem:true},{text:'– Pears.',listItem:true}])).toEqual([[],[]]);
    expect(kinds('- Wait here, she whispered.')).toEqual([['structure']]);
  });
  it('styles only the attributed speech, not speaker tags or narration',()=>{
    const text='Wait here, she whispered.';
    const [spans]=classify(text);
    expect(spans).toHaveLength(1);
    expect(text.slice(spans[0].start,spans[0].end)).toBe('Wait here,');
    expect(kinds('He said: Come inside.','She ran through the rain.')).toEqual([['conservative'],[]]);
  });
  it('uses contextual question-answer pairs rather than narrative person',()=>{
    expect(kinds('Are you leaving?','Yes, I have to.','I walked home.','He watched the rain.')).toEqual([['balanced'],['balanced'],[],[]]);
    expect(kinds('Why was I alone?','The rain continued.')).toEqual([[],[]]);
    expect(kinds('“Hello.”','Sure.')).toEqual([['quote'],['aggressive']]);
  });
  it('respects explicit block markup and existing quotes without overlap',()=>{
    expect(detectSpeech([{text:'Come inside.',explicitSpeech:true}])[0]).toEqual([{start:0,end:12,evidence:'structure'}]);
    expect(kinds('Alex: “Wait.”','Sarah: Come.')).toEqual([['quote'],['structure']]);
  });
  it('stores per-novel mode only, with bounded and validated keys',()=>{
    const store=new Map<string,string>();
    vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)});
    const id='a'.repeat(24), other='b'.repeat(24);
    writeDialogueOverride(id,'smart'); writeDialogueOverride(other,'off');
    expect(readDialogueOverride(id)).toBe('smart'); expect(readDialogueOverride(other)).toBe('off');
    writeDialogueOverride(id); expect(readDialogueOverride(id)).toBeUndefined();
    expect(readDialogueOverride('__proto__')).toBeUndefined();
  });
});
