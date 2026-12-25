// Usage: node cli.mjs SNAPSHOT INPUT_JSON OUTPUT_SNAPSHOT RESULT_JSON
// All paths must be local private temporary files. This command never contacts Dropbox or Sites.
import fs from 'node:fs/promises';import {loadSnapshot,execute} from './engine.mjs';import assert from 'node:assert/strict';
const [snapshotFile,inputFile,outputFile,resultFile]=process.argv.slice(2);if(!snapshotFile||!inputFile||!outputFile||!resultFile)throw Error('Missing local input/output paths');
if(new Set([snapshotFile,inputFile,outputFile,resultFile]).size!==4)throw Error('Input and output files must be separate');
const snapshot=JSON.parse(await fs.readFile(snapshotFile,'utf8')),request=JSON.parse(await fs.readFile(inputFile,'utf8'));
loadSnapshot(snapshot);const response=await execute('local',request.action,request.args??{});const next=await execute('local','export_data');assert.equal(next.schemaVersion,1);const prior=new Map(snapshot.records.map(r=>[r.kind+'\0'+r.id,r.payload]));let changed=next.records.length!==snapshot.records.length||next.records.some(r=>prior.get(r.kind+'\0'+r.id)!==r.payload);
if(changed)await fs.writeFile(outputFile,JSON.stringify(next,null,2),{flag:'wx',mode:0o600});await fs.writeFile(resultFile,JSON.stringify({changed,response,recordCount:next.records.length},null,2),{flag:'wx',mode:0o600});
