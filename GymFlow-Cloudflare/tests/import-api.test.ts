import assert from "node:assert/strict";
import {after,before,test} from "node:test";
import {Miniflare} from "miniflare";
import {POST as importPlan} from "../app/api/import/route";
import {GET as training,POST as saveTraining} from "../app/api/training/route";
import {GET as backup} from "../app/api/backup/route";
import {getDatabase} from "../db";
let mf:Miniflare;
const owner="pdf-test@example.com";
const request=(path:string,body?:object,user=owner,key="test-pdf-import-123456")=>new Request("https://gymflow.test"+path,{method:body?"POST":"GET",headers:{"cf-access-authenticated-user-email":user,"content-type":"application/json","idempotency-key":key},body:body?JSON.stringify(body):undefined});
before(async()=>{mf=new Miniflare({modules:true,script:"export default { fetch(){ return new Response('ok') } }",d1Databases:["DB"]});const DB=await mf.getD1Database("DB");(globalThis as typeof globalThis&{__GYMFLOW_ENV__?:{DB:unknown}}).__GYMFLOW_ENV__={DB};});
after(async()=>{delete (globalThis as typeof globalThis&{__GYMFLOW_ENV__?:unknown}).__GYMFLOW_ENV__;await mf.dispose();});
test("importazione atomica, settimane vuote, massimali condivisi e storico isolato",async()=>{
 const row={week:1,day:"A",name:"Panca Piana",muscleGroup:"PETTO",sets:5,reps:"3",percentage:"70",weight:"",notes:""};
 const draft={name:"PDF test",weeks:6,rows:[row,{...row,week:2,sets:6},{...row,day:"B",percentage:"57.5"},{...row,week:0,day:"?",name:"CRUNCH V",percentage:""}],warnings:[]};
 const response=await importPlan(request("/api/import",draft));assert.equal(response.status,201,await response.clone().text());
 const {planId}=await response.json() as {planId:number};
 const again=await importPlan(request("/api/import",draft));assert.equal((await again.json() as {planId:number}).planId,planId);
 const db=getDatabase();const weeks=await db.prepare("SELECT * FROM weeks WHERE plan_id=? ORDER BY position").bind(planId).all<{id:number;name:string}>();
 assert.equal(weeks.results.length,7);const w5=weeks.results.find(w=>w.name==="Settimana 5")!;
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE week=?").bind(w5.id).first<{n:number}>())!.n,0);
 const exercises=await db.prepare("SELECT id,week FROM exercises WHERE name='Panca Piana' ORDER BY position").all<{id:number;week:number}>();
 const first=exercises.results[0],second=exercises.results[1],otherDay=exercises.results[2];
 assert.equal((await saveTraining(request("/api/training",{exerciseId:first.id,action:"max",kg:"117.5"}))).status,200);
 assert.equal((await saveTraining(request("/api/training",{exerciseId:first.id,action:"set",setNumber:1,kg:"82.25",reps:"3",note:"effettivo"}))).status,200);
 const data=await (await training(request(`/api/training?exerciseId=${second.id}`))).json() as {max:string;previous:{kg:string}[];current:unknown[]};
 assert.equal(data.max,"117.5");assert.equal(data.previous[0].kg,"82.25");assert.equal(data.current.length,0);
 const other=await (await training(request(`/api/training?exerciseId=${otherDay.id}`))).json() as {max:string;previous:unknown[]};assert.equal(other.max,"117.5");assert.equal(other.previous.length,0);
 assert.equal((await training(request(`/api/training?exerciseId=${first.id}`,undefined,"another@example.com"))).status,400);
 const invalid=await importPlan(request("/api/import",{...draft,rows:[{...row,sets:-1}]},owner,"invalid-import-123456"));assert.equal(invalid.status,400);
 await db.prepare("DELETE FROM exercises WHERE id=?").bind(first.id).run();
 const exported=await (await backup(request("/api/backup"))).json() as {performed_sets:unknown[];exercise_maxima:unknown[]};assert.equal(exported.performed_sets.length,1);assert.equal(exported.exercise_maxima.length,1);
});

type TrainingState={previous:Array<{kg:string;set_number:number;reps:string}>;previousWeekName:string|null;current:unknown[];completed:boolean};
async function trainingState(id:number,user:string){const response=await training(request(`/api/training?exerciseId=${id}`,undefined,user));assert.equal(response.status,200);return await response.json() as TrainingState;}
async function progressFixture(user:string,key:string){
 const row={week:1,day:"A",name:"Panca Piana",muscleGroup:"PETTO",sets:3,reps:"5",percentage:"",weight:"",notes:""};
 const rows=[row,{...row,week:2},{...row,week:3,name:"Panca piana"},{...row,week:4},{...row,day:"B"},{...row,week:4,day:"B"},{...row,name:"Squat"}];
 const response=await importPlan(request("/api/import",{name:"Progressi",weeks:4,rows,warnings:[]},user,key));
 assert.equal(response.status,201,await response.clone().text());
 const {planId}=await response.json() as {planId:number};
 const exercises=await getDatabase().prepare("SELECT e.id,e.name,w.name AS week_name,wo.name AS day_name FROM exercises e JOIN weeks w ON w.id=e.week JOIN workouts wo ON wo.id=e.workout_id WHERE e.owner_email=? AND w.plan_id=? ORDER BY e.position").bind(user,planId).all<{id:number;name:string;week_name:string;day_name:string}>();
 const find=(week:number,day="A",name="panca piana")=>exercises.results.find(e=>e.week_name===`Settimana ${week}`&&e.day_name===`Allenamento ${day}`&&e.name.toLowerCase()===name)!.id;
 return {planId,find};
}
test("peso precedente: ultima settimana registrata, serie distinte e nessuna confusione tra giorni o schede",async()=>{
 const user="previous-weights@example.com",{find}=await progressFixture(user,"previous-weights-fixture");
 const save=async(id:number,kg:string,series=1)=>{const r=await saveTraining(request("/api/training",{exerciseId:id,action:"set",setNumber:series,kg,reps:"5",note:""},user));assert.equal(r.status,200);};
 await save(find(1),"10.25");await save(find(1),"11.125",2);await save(find(1,"B"),"99");await save(find(1,"A","squat"),"200");
 let state=await trainingState(find(3),user);
 assert.equal(state.previousWeekName,"Settimana 1");assert.deepEqual(state.previous.map(s=>s.kg),["10.25","11.125"]);assert.equal(state.current.length,0);
 await save(find(3),"17.4375");
 state=await trainingState(find(4),user);assert.equal(state.previousWeekName,"Settimana 3");assert.deepEqual(state.previous.map(s=>s.kg),["17.4375"]);
 state=await trainingState(find(4,"B"),user);assert.equal(state.previousWeekName,"Settimana 1");assert.equal(state.previous[0].kg,"99");
 assert.equal((await trainingState(find(1),user)).previousWeekName,null);
 const other=await progressFixture(user,"another-plan-weights-key");
 assert.equal((await trainingState(other.find(4),user)).previous.length,0);
});
test("completamento esercizio persistente, reversibile, isolato per settimana e senza registrazioni fittizie",async()=>{
 const user="exercise-completion@example.com",{planId,find}=await progressFixture(user,"completion-fixture-12345"),id=find(1);
 assert.equal((await trainingState(id,user)).completed,false);
 const toggle=(completed:unknown,account=user)=>saveTraining(request("/api/training",{exerciseId:id,action:"complete",completed},account));
 assert.equal((await toggle(true)).status,200);
 const state=await trainingState(id,user);assert.equal(state.completed,true);assert.equal(state.current.length,0);
 assert.equal((await trainingState(find(2),user)).completed,false);assert.equal((await trainingState(find(1,"B"),user)).completed,false);
 assert.equal((await toggle(false,"unauthorized@example.com")).status,400);assert.equal((await trainingState(id,user)).completed,true);
 assert.equal((await toggle("yes")).status,400);assert.equal((await trainingState(id,user)).completed,true);
 assert.equal((await toggle(false)).status,200);assert.equal((await trainingState(id,user)).completed,false);
 await toggle(true);await toggle(true);
 const data=await (await backup(request("/api/backup",undefined,user))).json() as {exercise_completion:Array<{exercise_id:number;completed:number}>;performed_sets:unknown[]};
 assert.equal(data.exercise_completion.length,1);assert.equal(data.exercise_completion[0].exercise_id,id);assert.equal(data.exercise_completion[0].completed,1);assert.equal(data.performed_sets.length,0);
 await getDatabase().prepare("UPDATE workout_plans SET archived=1 WHERE id=? AND owner_email=?").bind(planId,user).run();
 assert.equal((await toggle(false)).status,400);assert.equal((await trainingState(id,user)).completed,true);
});

type LegacyState=TrainingState&{previousSaved:{kg:string;kind:string;weekName:string;dayName:string}|null;currentSavedWeight:{kg:string;kind:string}|null;hasEarlierWeeks:boolean};
test("Face pull W1/B viene recuperato in W2/B anche dal campo Carico e con nomi giornata diversi",async()=>{
 const user="face-pull-regression@example.com";
 const row={week:1,day:"B",name:"Face pull",muscleGroup:"SPALLE",sets:3,reps:"15",percentage:"",weight:"17.4375",notes:""};
 const rows=[row,{...row,week:2,name:"Face-pull",weight:""},{...row,day:"A",weight:"90"},{...row,day:"A",week:2,weight:""},{...row,day:"C",weight:"75"},{...row,day:"C",week:2,weight:""}];
 const imported=await importPlan(request("/api/import",{name:"Face pull",weeks:2,rows,warnings:[]},user,"face-pull-regression-key"));
 assert.equal(imported.status,201);
 const {planId}=await imported.json() as {planId:number};
 const db=getDatabase();
 const all=await db.prepare("SELECT e.id,e.workout_id,w.name AS week_name,wo.name AS day_name FROM exercises e JOIN weeks w ON w.id=e.week JOIN workouts wo ON wo.id=e.workout_id WHERE e.owner_email=? AND w.plan_id=?").bind(user,planId).all<{id:number;workout_id:number;week_name:string;day_name:string}>();
 const first=all.results.find(e=>e.week_name==="Settimana 1"&&e.day_name==="Allenamento B")!;
 const second=all.results.find(e=>e.week_name==="Settimana 2"&&e.day_name==="Allenamento B")!;
 await db.prepare("UPDATE exercises SET weight=? WHERE id=?").bind("17,4375 kg",first.id).run();
 await db.prepare("UPDATE workouts SET name='B' WHERE id=?").bind(first.workout_id).run();
 await db.prepare("UPDATE workouts SET name='  ALLENAMENTO   B  ' WHERE id=?").bind(second.workout_id).run();
 let state=await trainingState(second.id,user) as LegacyState;
 assert.equal(state.previousSaved?.kg,"17.4375");assert.equal(state.previousSaved?.weekName,"Settimana 1");assert.equal(state.previous.length,0);assert.equal(state.current.length,0);
 for(const [day,kg] of [["A","90"],["C","75"]]){
  const target=all.results.find(e=>e.week_name==="Settimana 2"&&e.day_name===`Allenamento ${day}`)!;
  assert.equal((await trainingState(target.id,user) as LegacyState).previousSaved?.kg,kg);
 }
 const initial=await trainingState(first.id,user) as LegacyState;
 assert.equal(initial.hasEarlierWeeks,false);assert.equal(initial.previousSaved,null);assert.equal(initial.previous.length,0);assert.equal(initial.currentSavedWeight?.kg,"17.4375");
 const saved=await saveTraining(request("/api/training",{exerciseId:first.id,action:"set",setNumber:1,kg:"19.125",reps:"15",note:""},user));assert.equal(saved.status,200);
 // Existing snapshots may have older keys and slightly different PDF typography.
 await db.prepare("UPDATE performed_sets SET exercise_key=?,exercise_name=?,day_name=? WHERE owner_email=? AND exercise_id=?").bind("facepull","Face\u00a0pull","Allenamento B",user,first.id).run();
 state=await trainingState(second.id,user) as LegacyState;
 assert.equal(state.previousSaved,null);assert.equal(state.previous[0].kg,"19.125");assert.equal(state.current.length,0);
 assert.equal((await training(request(`/api/training?exerciseId=${second.id}`,undefined,"outside@example.com"))).status,400);
});
test("carichi base e percentuali precedenti sono mostrati senza inventare serie eseguite",async()=>{
 const user="base-weight-history@example.com",{find}=await progressFixture(user,"base-weight-history-key");
 const db=getDatabase();
 await db.prepare("UPDATE exercises SET base_weight='117.5',weight_percentage=62.5,weight='' WHERE id=?").bind(find(1)).run();
 let state=await trainingState(find(2),user) as LegacyState;
 assert.equal(state.previousSaved?.kg,"73.4375");assert.equal(state.previousSaved?.kind,"calculated");assert.equal(state.previous.length,0);assert.equal(state.current.length,0);
 await db.prepare("UPDATE exercises SET base_weight='12.75',weight_percentage=NULL,weight='' WHERE id=?").bind(find(1)).run();
 state=await trainingState(find(2),user) as LegacyState;
 assert.equal(state.previousSaved?.kg,"12.75");assert.equal(state.previousSaved?.kind,"base");
 const other=await progressFixture(user,"separate-scheme-face-key");
 assert.equal((await trainingState(other.find(2),user) as LegacyState).previousSaved,null);
});
