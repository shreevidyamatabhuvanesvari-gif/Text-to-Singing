import test from "node:test";
import assert from "node:assert/strict";
import {analyzeSanskritText,selfTest} from "../assets/js/engines/sanskrit-pronunciation-engine.js";
test("Sanskrit engine self-test passes",()=>assert.equal(selfTest().status,"PASSED"));
test("preserves exact source and grapheme spans",()=>{const s="नमः शिवाय।",o=analyzeSanskritText(s);assert.equal(o.events.map(e=>e.source).join(""),s);for(const e of o.events)assert.equal(s.slice(e.sourceStart,e.sourceEnd),e.source);});
test("classifies vowel length and matras",()=>{const a=analyzeSanskritText("अ आ कि की कु कू").events.filter(e=>e.type==="akshara");assert.deepEqual(a.map(e=>e.vowel),["a","aa","i","ii","u","uu"]);assert.deepEqual(a.map(e=>e.vowelLength),["short","long","short","long","short","long"]);});
test("distinguishes anusvara, chandrabindu and visarga",()=>{const a=analyzeSanskritText("अं अँ अः").events.filter(e=>e.type==="akshara");assert.deepEqual(a.map(e=>[e.nasal,e.visarga]),[[true,false],[true,false],[false,true]]);});
test("retains Vedic accent and warns recitation profile is absent",()=>{const a=analyzeSanskritText("अ॑ अ॒");assert.ok(a.events.some(e=>e.vedicMarks?.includes("॑")));assert.ok(a.diagnostics.some(d=>d.code==="VEDIC_ACCENT_PROFILE_REQUIRED"));});
test("does not silently accept Latin characters",()=>assert.ok(analyzeSanskritText("अA").diagnostics.some(d=>d.code==="UNSUPPORTED_CHARACTER")));
test("does not mark whitespace-only input singable",()=>assert.equal(analyzeSanskritText("   ").supported,false));

test("preserves a terminal virama consonant",()=>{const a=analyzeSanskritText("त्").events.find(e=>e.type==="akshara");assert.equal(a.onset,"त");assert.equal(a.consonantOnly,true);assert.equal(a.vowel,null);});

test("classifies non-accent Vedic recitation marks separately",()=>{const a=analyzeSanskritText("अ᳐");assert.ok(a.diagnostics.some(d=>d.code==="VEDIC_RECITATION_PROFILE_REQUIRED"));});
