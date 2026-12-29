import test from "node:test";
import assert from "node:assert/strict";
import { analyzeHindiText, hindiPronunciationSelfTest as selfTest } from "../assets/js/engines/combined-singing-support.js?v=20261230-01";

test("Hindi engine self-test passes",()=>assert.equal(selfTest().status,"PASSED"));
test("word-final schwa deletion applies to kamal",()=>{const x=analyzeHindiText("कमल").events.filter(e=>e.type==="akshara");assert.equal(x.at(-1).vowel,null);assert.equal(x.at(-1).deletedSchwa,true);});
test("explicit long vowel is preserved",()=>assert.equal(analyzeHindiText("राजा").events.filter(e=>e.type==="akshara").at(-1).vowel,"aa"));
test("internal deletion is conservative and lexicon-gated",()=>{const a=analyzeHindiText("करना").events.filter(e=>e.type==="akshara");assert.equal(a[1].deletedSchwa,true);assert.equal(analyzeHindiText("कमल").events.filter(e=>e.type==="akshara")[0].vowel,"a");});
test("source offsets preserve original text",()=>{const s="नमक खाओ।",x=analyzeHindiText(s);assert.equal(x.events.map(e=>e.source).join(""),s);for(const e of x.events)assert.equal(s.slice(e.sourceStart,e.sourceEnd),e.source);});
test("unsupported Latin text is rejected",()=>assert.equal(analyzeHindiText("नमक hello").supported,false));
test("clusters and terminal virama are preserved",()=>{const x=analyzeHindiText("शक्ति त्").events.filter(e=>e.type==="akshara");assert.ok(x.some(e=>e.onset==="क्त"));assert.ok(x.some(e=>e.consonantOnly&&e.vowel===null));});
