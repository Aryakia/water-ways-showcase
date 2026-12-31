import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const read=async p=>JSON.parse(await readFile(p,"utf8"));
const c=await read("public/verified-water-sd-studies.json"), old=await read("tests/20261231-discovery-baseline.json"),graph=await read("public/water-ways-knowledge-graph.json");
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const all=c.basins.flatMap(b=>b.studies).concat(c.nonSpatialStudies);
test("all 65 previously published study objects and 46 system metadata objects remain byte-equivalent canonical JSON",()=>{
 for(const [id,expected] of Object.entries(old.studyHashes)){const s=all.find(s=>s.id===id);assert.ok(s,id);assert.equal(hash(s),expected,id)}
 for(const [id,expected] of Object.entries(old.systemHashes)){const b=c.basins.find(b=>b.id===id);assert.ok(b,id);const {studies,...meta}=b;assert.equal(hash(meta),expected,id)}
});
test("Canadian supplement links two named cases, keeps two broad regional cases unmapped, and never duplicates DOI",()=>{
 for(const [id,bid] of [["chhipi-shrestha-2018-penticton-nzw","penticton-urban-water"],["halbe-adamowski-2011-du-chene","du-chene-watershed"]]){assert.ok(c.basins.find(b=>b.id===bid).studies.some(s=>s.id===id));assert.ok(graph.edges.studyWaterSystem.some(e=>e.studyId==="study:"+id&&e.waterSystemId==="water-system:"+bid))}
 for(const id of ["wu-2021-wef-sask","rehan-2015-ontario-utility-finance"]){assert.ok(c.nonSpatialStudies.find(s=>s.id===id));assert.ok(!graph.edges.studyWaterSystem.some(e=>e.studyId==="study:"+id))}
 const newIDs=all.filter(s=>!(s.id in old.studyHashes));assert.equal(newIDs.length,4);for(const s of newIDs){assert.match(s.sourceUrl,/^https:\/\/doi\.org\//);assert.equal(all.filter(a=>a.sourceUrl.toLowerCase()===s.sourceUrl.toLowerCase()).length,1);assert.equal(s.sourceType,"peer-reviewed journal")}
});
