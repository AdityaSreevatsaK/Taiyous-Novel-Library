import { dialogueRanges } from './dialogue';
import type { DialogueDetection, DialogueSensitivity } from '../types';

export const DETECTION_MODES = ['off', 'quotes', 'structure', 'smart'] as const;
export const SENSITIVITIES = ['conservative', 'balanced', 'aggressive'] as const;
export const isDialogueDetection = (v: unknown): v is DialogueDetection => DETECTION_MODES.some(m => m === v);
export const isDialogueSensitivity = (v: unknown): v is DialogueSensitivity => SENSITIVITIES.some(m => m === v);
export type Evidence = 'quote' | 'structure' | 'conservative' | 'balanced' | 'aggressive';
export type SpeechSpan = { start: number; end: number; evidence: Evidence };
export type ProseBlock = { text: string; explicitSpeech?: boolean; listItem?: boolean };
export const EVIDENCE_ORDER: readonly Evidence[] = ['quote','structure','conservative','balanced','aggressive'];
export function visibleEvidence(mode: DialogueDetection, sensitivity: DialogueSensitivity): readonly Evidence[] {
  if (mode === 'off') return [];
  if (mode === 'quotes') return ['quote'];
  if (mode === 'structure') return ['quote','structure'];
  return EVIDENCE_ORDER.slice(0, 3 + SENSITIVITIES.indexOf(sensitivity));
}

const verb = '(?:said|asked|replied|answered|whispered|shouted|murmured|called|cried|yelled|exclaimed|responded|muttered|snapped)';
const person = "(?:he|she|they|I|we|[A-Z][a-z]{1,24}(?: [A-Z][a-z]{1,24})?)";
const suffix = new RegExp("([,!?\\.])\\s+(" + person + "\\s+" + verb + "|" + verb + "\\s+" + person + ")(?:\\s+(?:softly|quietly|loudly|calmly|finally))?\\.?$", 'i');
const prefix = new RegExp("^" + person + "\\s+" + verb + "\\s*:\\s+", 'i');
const label = /^([\p{Lu}][\p{L}'’-]{1,24}(?: [\p{Lu}][\p{L}'’-]{1,24}){0,2}):\s+(\S.*)$/u;
const dash = /^(?:\u2014|\u2013)\s*(?=\p{L})/u;
const asciiDash = /^-\s+(?=\p{L})/u;
const question = /^(?:who|what|where|when|why|how|are|is|am|do|does|did|can|could|will|would|should|have|has|may|shall)\b/i;
const response = /^(?:yes|no|maybe|of course|not really|certainly|sure|absolutely|all right|okay|i (?:can(?:not|'t)?|will|won't|don't|do not|didn't|think|know|have|haven't|am|was))\b/i;
const suspiciousLabel = /^(?:chapter|part|volume|book|note|warning|system|status|level|rank|quest|skill|hp|mp|exp|time|date|location|objective|author|translator|editor|summary|description|title|name|inventory|reward|notification|achievement|condition|requirements?)\b/i;
const narrative = /^(?:he|she|they|the|a|an|it|there|this|that|when|as|after|before|while|then)\s/i;
function bounded(text: string) { return text.length >= 3 && text.length <= 320 && !/^\s*(?:\d+[.)]|\[|\{|#|\*|https?:)/.test(text); }
function span(text: string, start: number, end: number, evidence: Evidence): SpeechSpan | undefined {
  while (start < end && /\s/u.test(text[start])) start++;
  while (end > start && /\s/u.test(text[end-1])) end--;
  return end > start ? {start,end,evidence} : undefined;
}

/** Classify bounded chapter-local blocks once per selected policy. Evidence
 * levels are ordinal rules, not calibrated probabilities. Policy changes
 * rebuild from the original source CFI. No model, network or private cache. */
export function detectSpeech(blocks: readonly ProseBlock[], mode: DialogueDetection = 'smart', sensitivity: DialogueSensitivity = 'aggressive'): SpeechSpan[][] {
  if (mode === 'off') return blocks.map(() => []);
  const raw = blocks.map(b => b.text);
  const result: SpeechSpan[][] = dialogueRanges(raw).map(spans => spans.map(s => ({...s,evidence:'quote'})));
  if (mode === 'quotes') return result;
  // Reuse trimmed text, validity and attribution matches across all passes.
  // Keep the existing chapter-wide evidence (including cues in quoted or
  // otherwise ineligible paragraphs); only the repeated evaluation changes.
  const trimmed = raw.map(t => t.trim());
  const eligible = trimmed.map(bounded);
  const labels = trimmed.map(t => label.exec(t));
  const labelNames = new Set<string>();
  let dashCount = 0;
  for (let i=0;i<raw.length;i++) {
    const match = labels[i];
    if (match && !suspiciousLabel.test(match[1])) labelNames.add(match[1].toLocaleLowerCase());
    if (!blocks[i].listItem && eligible[i] && dash.test(trimmed[i])) dashCount++;
  }
  const tails = trimmed.map(t => suffix.exec(t));
  const heads: (RegExpExecArray | null | undefined)[] = trimmed.map((t,i) => tails[i] ? undefined : prefix.exec(t));
  const contextual = tails.map((tail,i) => !!tail || !!heads[i]);
  function add(i: number, start: number, end: number, evidence: Evidence) {
    if (result[i].length) return;
    const found = span(raw[i],start,end,evidence);
    if (found) result[i].push(found);
  }
  for (let i=0;i<raw.length;i++) {
    const full=raw[i], text=trimmed[i], start=full.indexOf(text);
    if (!text || result[i].length) continue;
    if (blocks[i].explicitSpeech) { add(i,start,start+text.length,'structure'); continue; }
    if (!eligible[i] || blocks[i].listItem) continue;
    const named=labels[i];
    // Require multiple distinct speaker labels within this chapter; metadata
    // and RPG status blocks are not a script-like conversation.
    if (named && labelNames.size >= 2 && !suspiciousLabel.test(named[1])) {
      add(i,start+text.indexOf(named[2]),start+text.length,'structure'); continue;
    }
    if ((dashCount >= 2 && dash.test(text)) || (asciiDash.test(text) && contextual[i])) {
      const tail=tails[i];
      add(i,start,start+(tail ? tail.index+1 : text.length),'structure'); continue;
    }
    if (mode === 'structure') continue;
    const tail=tails[i];
    if (tail && tail.index > 1 && !narrative.test(text)) {
      add(i,start,start+tail.index+1,'conservative'); continue;
    }
    const head=heads[i] === undefined ? prefix.exec(text) : heads[i];
    if (head && head[0].length < text.length) {
      add(i,start+head[0].length,start+text.length,'conservative'); continue;
    }
  }
  if (mode === 'structure') return result;
  // Require an adjacent question/response pair, never a first-person pronoun
  // or a question alone. Conservative mode requires nearby explicit cues;
  // balanced mode accepts strong conventional responses. Aggressive mode is
  // limited to shorter conversational replies next to a marked utterance.
  for (let i=0;i+1<raw.length;i++) {
    const a=trimmed[i], b=trimmed[i+1];
    if (blocks[i].listItem || blocks[i+1].listItem || !eligible[i]||!eligible[i+1]||!question.test(a)||!a.endsWith('?')||!response.test(b)||!/[.!?]$/.test(b)) continue;
    if (a.length>180 || b.length>180) continue;
    const near = [i-1,i,i+1,i+2].some(j => contextual[j] || result[j]?.some(s => s.evidence==='quote'||s.evidence==='structure'));
    if (!near && sensitivity === 'conservative') continue;
    const evidence: Evidence=near?'conservative':'balanced';
    add(i,0,raw[i].length,evidence); add(i+1,0,raw[i+1].length,evidence);
  }
  if (sensitivity !== 'aggressive') return result;
  for (let i=0;i<raw.length;i++) {
    const t=trimmed[i];
    if (blocks[i].listItem || t.length>90 || !eligible[i] || !response.test(t) || !/[.!?]$/.test(t)) continue;
    if ([i-1,i+1].some(j=>result[j]?.some(s=>s.evidence==='quote'||s.evidence==='structure'||s.evidence==='conservative')))
      add(i,0,raw[i].length,'aggressive');
  }
  return result;
}

const OVERRIDE_KEY = 'taiyou.dialogue-overrides.v1';
const validId = (id: string) => /^[0-9a-f]{24}$/.test(id);
export function readDialogueOverride(id: string): DialogueDetection | undefined {
  if (!validId(id)) return;
  try {
    const data = JSON.parse(localStorage.getItem(OVERRIDE_KEY) || '{}');
    return Object.hasOwn(data,id) && isDialogueDetection(data[id]) ? data[id] : undefined;
  } catch { return; }
}
export function writeDialogueOverride(id: string, mode?: DialogueDetection): void {
  if (!validId(id)) return;
  try {
    const data = JSON.parse(localStorage.getItem(OVERRIDE_KEY) || '{}');
    const safe = Object.fromEntries(Object.entries(data ?? {}).filter(([key,value])=>validId(key)&&isDialogueDetection(value)).slice(-4999));
    if (mode) safe[id]=mode; else delete safe[id];
    localStorage.setItem(OVERRIDE_KEY,JSON.stringify(safe));
  } catch { /* storage unavailable; current session preference still works */ }
}
