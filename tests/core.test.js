import {test} from "node:test";
import assert from "node:assert/strict";
import {pairShots,prematch,orient,summary,validateShot,context,localStamp} from "../fc-core.js";
                                                            
const profile              ={username:"test-user",team:"FC Barcelona",platform:"PS5",controls:"Classic"};
const opp={username:"example",wins:36,draws:7,losses:10,division:4};
const date="2026-12-25T18:00:00";
function fact(left="FC Barcelona",right="Real Madrid",lg=3,rg=1,matchTime="92:08")     {return {id:"f",type:"facts",capturedAt:date,data:{left:{team:left,goals:lg,xg:2.5,shots:10,duels:20,duelsWon:8,possession:55,passAccuracy:90},right:{team:right,goals:rg,xg:1.5,shots:6,duels:10,duelsWon:3,possession:45,passAccuracy:70},matchTime}}}
const o     ={id:"o",type:"opponent",capturedAt:"2026-12-25T18:00:25",data:opp};
const r     ={id:"r",type:"results",capturedAt:"2026-12-25T18:00:40",data:{username:"test-user",opponentUsername:"example",yourTeam:"FC Barcelona",opponentTeam:"FC Barcelona",yourGoals:1,opponentGoals:3}};
test("subtract opponent's loss after user win",()=>assert.deepEqual(prematch(opp,"W"),{wins:36,draws:7,losses:9,division:4,season:undefined,promotions:undefined,relegations:undefined,titles:undefined}));
test("sort and pair complete different-team matches",()=>{const {matches,pending}=pairShots([o,fact()],profile);assert.equal(matches.length,1);assert.equal(matches[0].side,"left");assert.equal(matches[0].outcome,"W");assert.equal(pending.length,0);assert.equal(summary(matches).metrics.xgDiff,1)});
test("mirror match resolved by season score even when our side is right",()=>{const {matches}=pairShots([r,o,fact("FC Barcelona","FC Barcelona")],profile);assert.equal(matches[0].side,"right");assert.equal(matches[0].outcome,"L");assert.equal(matches[0].preCareer?.wins,35)});
test("draw mirror cannot be assigned",()=>{const {matches}=pairShots([o,fact("FC Barcelona","FC Barcelona",2,2)],profile);assert.equal(matches[0].side,null);assert.equal(matches[0].outcome,"D");assert.equal(summary(matches).valid,0)});
test("short match does not imply official outcome",()=>{const {matches}=pairShots([o,fact("FC Barcelona","Real Madrid",3,0,"22:37")],profile);assert.equal(matches[0].complete,false);assert.equal(matches[0].outcome,null);assert.equal(summary(matches).valid,0)});
test("ambiguous timestamp candidates remain unpaired",()=>{const o2={...o,id:"o2",capturedAt:"2026-12-25T18:00:45"};const p=pairShots([o,o2,fact()],profile);assert.equal(p.matches.length,0);assert.equal(p.pending.length,3)});
test("only original recent timestamps accepted, invalid calendar values rejected",()=>{assert.equal(localStamp("2026:12:25 18:00:00"),date);assert.throws(()=>localStamp("2026-02-31T18:00:00"));assert.throws(()=>localStamp("2026-12-25"))});
test("reject impossible possession",()=>{const s=fact();s.data.right.possession=5;assert.throws(()=>validateShot(s))});
test("pooled metric avoids division by zero",()=>{const f=fact();f.data.left.shots=0;f.data.left.xg=0;const m=pairShots([o,f],profile).matches;assert.equal(summary(m).metrics.you_xgPerShot,null)});
test("empty metrics stay null",()=>assert.equal(summary([]).metrics.xgDiff,null));
test("windows show no fabricated prior periods",()=>assert.equal(context([]).windows[0].previous.valid,0));
