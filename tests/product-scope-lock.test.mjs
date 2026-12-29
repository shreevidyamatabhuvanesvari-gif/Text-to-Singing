import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const [provider,ui,agents,readme]=await Promise.all([
 readFile(new URL("../assets/js/engines/local-female-singing-provider.js",import.meta.url),"utf8"),
 readFile(new URL("../index.html",import.meta.url),"utf8"),
 readFile(new URL("../AGENTS.md",import.meta.url),"utf8"),
 readFile(new URL("../README.md",import.meta.url),"utf8")]);
test("provider declares only Sanskrit and Hindi",()=>assert.ok(provider.includes('Object.freeze(["sa", "hi"])')));
test("UI exposes only Sanskrit and Hindi",()=>assert.deepEqual([...ui.matchAll(/data-language="([^"]+)"/g)].map(m=>m[1]),["sa","hi"]));
test("documents enforce exact owner signature",()=>{for(const d of [agents,readme]){assert.ok(d.includes("✍️ Anjali Awasthi"));assert.match(d,/तीसरी भाषा|third language/);}});
