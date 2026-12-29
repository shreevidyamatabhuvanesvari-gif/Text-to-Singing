import test from "node:test";
import assert from "node:assert/strict";
import {planHindustaniMusic,selfTest,getMusicProfiles} from "../assets/js/engines/hindustani-music-planner.js";
test("music planner self-tests",()=>assert.equal(selfTest().status,"PASSED"));
test("only the requested raga swaras are emitted",()=>{const p=planHindustaniMusic(Array.from({length:24},()=>({type:"syllable",vowel:"a",vowelLength:"short"})),{raga:"bhairav"});assert.ok(p.events.filter(e=>e.type==="syllable").every(e=>[0,1,4,5,7,8,11].includes(e.pitchOffset)));});
test("teentaal marks sam and khali",()=>{const p=planHindustaniMusic(Array.from({length:12},()=>({type:"syllable",vowel:"a",vowelLength:"short"})));assert.equal(p.events[0].tala.sam,true);assert.equal(p.events[8].tala.khali,true);});
test("long vowels sustain longer than short vowels",()=>{const p=planHindustaniMusic([{type:"syllable",vowel:"a",vowelLength:"short"},{type:"syllable",vowel:"aa",vowelLength:"long"}]);assert.ok(p.events[1].matras>p.events[0].matras);});
test("profiles remain explicit and finite",()=>{assert.deepEqual(getMusicProfiles().ragas,["yaman","bhairav","kafi"]);assert.deepEqual(getMusicProfiles().talas,["teentaal","dadra","keherwa"]);});
