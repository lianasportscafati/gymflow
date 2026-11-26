import {getAuthenticatedEmail} from "../../../db";
import {trainingDatabase} from "../../../lib/training-store";
import {exerciseKey} from "../../../lib/pdf-plan";
import {decimal} from "../../../lib/decimal";
import {matchesExercise,savedWeight} from "../../../lib/training-history";
export type SetLog={id:number;exercise_id:number;exercise_key:string;exercise_name:string;plan_name:string;week_name:string;day_name:string;set_number:number;kg:string;reps:string;note:string;recorded_at:string};
async function context(request:Request,id:unknown){
 const owner=getAuthenticatedEmail(request),db=await trainingDatabase(),exerciseId=Number(id);
 if(!Number.isInteger(exerciseId)||exerciseId<1)throw new Error("Esercizio non valido");
 const exercise=await db.prepare(`SELECT e.id,e.name,e.sets,e.week,e.weight,e.base_weight,e.weight_percentage,w.plan_id,w.name AS week_name,w.position,p.name AS plan_name,p.archived,wo.name AS day_name FROM exercises e JOIN weeks w ON w.id=e.week JOIN workout_plans p ON p.id=w.plan_id JOIN workouts wo ON wo.id=e.workout_id WHERE e.id=? AND e.owner_email=? AND w.owner_email=? AND p.owner_email=? AND wo.owner_email=?`).bind(exerciseId,owner,owner,owner,owner).first<{id:number;name:string;sets:number;week:number;weight:string;base_weight:string;weight_percentage:number|null;plan_id:number;week_name:string;position:number;plan_name:string;day_name:string;archived:number}>();
 if(!exercise)throw new Error("Esercizio non trovato");return {owner,db,exercise,key:exerciseKey(exercise.name)};
}
export async function GET(request:Request){
 try{
  const {owner,db,exercise,key}=await context(request,new URL(request.url).searchParams.get("exerciseId"));
  let max=await db.prepare("SELECT kg FROM exercise_maxima WHERE owner_email=? AND exercise_key=?").bind(owner,key).first<{kg:string}>();
  if(!max){const maxima=await db.prepare("SELECT exercise_key,kg FROM exercise_maxima WHERE owner_email=?").bind(owner).all<{exercise_key:string;kg:string}>();max=maxima.results.find(m=>exerciseKey(m.exercise_key)===key)??null;}
  const current=await db.prepare("SELECT * FROM performed_sets WHERE owner_email=? AND exercise_id=? ORDER BY set_number").bind(owner,exercise.id).all<SetLog>();
  // Match canonical exercise/day names, including records written before normalization.
  const candidates=await db.prepare(`SELECT s.*,w.name AS source_week_name,w.position AS source_position FROM performed_sets s JOIN weeks w ON w.id=s.week_id AND w.owner_email=s.owner_email AND w.plan_id=s.plan_id WHERE s.owner_email=? AND s.plan_id=? AND w.position<? AND w.name NOT LIKE 'Da assegnare%' ORDER BY w.position DESC,s.set_number,s.recorded_at DESC`).bind(owner,exercise.plan_id,exercise.position).all<SetLog&{week_id:number;source_week_name:string;source_position:number}>();
  const matched=candidates.results.filter(s=>matchesExercise(s.exercise_name,s.day_name,exercise.name,exercise.day_name));
  const latest=matched[0];
  const previous=latest?matched.filter(s=>s.week_id===latest.week_id).sort((a,b)=>a.set_number-b.set_number):[];
  const savedCandidates=await db.prepare(`SELECT e.id,e.name,e.weight,e.base_weight,e.weight_percentage,w.name AS week_name,w.position,wo.name AS day_name FROM exercises e JOIN weeks w ON w.id=e.week AND w.owner_email=e.owner_email JOIN workouts wo ON wo.id=e.workout_id AND wo.owner_email=e.owner_email AND wo.week_id=w.id WHERE e.owner_email=? AND w.plan_id=? AND w.position<? AND w.name NOT LIKE 'Da assegnare%' ORDER BY w.position DESC,e.position,e.id`).bind(owner,exercise.plan_id,exercise.position).all<{id:number;name:string;weight:string;base_weight:string;weight_percentage:number|null;week_name:string;position:number;day_name:string}>();
  const savedSource=savedCandidates.results.find(s=>matchesExercise(s.name,s.day_name,exercise.name,exercise.day_name)&&savedWeight(s)!==null);
  const previousSaved=!previous.length&&savedSource?{...savedWeight(savedSource)!,weekName:savedSource.week_name,dayName:savedSource.day_name}:null;
  const currentSavedWeight=savedWeight(exercise);
  const earlier=await db.prepare("SELECT id FROM weeks WHERE owner_email=? AND plan_id=? AND position<? AND name NOT LIKE 'Da assegnare%' LIMIT 1").bind(owner,exercise.plan_id,exercise.position).first<{id:number}>();
  const completion=await db.prepare("SELECT completed FROM exercise_completion WHERE owner_email=? AND exercise_id=?").bind(owner,exercise.id).first<{completed:number}>();
  return Response.json({max:max?.kg??"",current:current.results,previous,previousWeekName:latest?.source_week_name??previousSaved?.weekName??null,previousSaved,currentSavedWeight,hasEarlierWeeks:!!earlier,completed:completion?.completed===1},{headers:{"cache-control":"no-store"}});
 }catch(e){return Response.json({error:e instanceof Error?e.message:"Errore"},{status:400});}
}
export async function POST(request:Request){
 try{
  const body=await request.json() as {exerciseId:number;action:string;kg:string;setNumber:number;reps:string;note:string;completed?:boolean};
  const {owner,db,exercise,key}=await context(request,body.exerciseId);
  if(exercise.archived)throw new Error("Ripristina la scheda per aggiornare l’allenamento");
  if(body.action==="complete"){
   if(typeof body.completed!=="boolean")throw new Error("Stato completamento non valido");
   await db.prepare("INSERT INTO exercise_completion(owner_email,exercise_id,completed,updated_at) VALUES(?,?,?,?) ON CONFLICT(owner_email,exercise_id) DO UPDATE SET completed=excluded.completed,updated_at=excluded.updated_at").bind(owner,exercise.id,body.completed?1:0,new Date().toISOString()).run();
   return Response.json({saved:true,completed:body.completed});
  }
  if(typeof body.kg!=="string")throw new Error("Inserisci i kg");decimal(body.kg);
  const kg=body.kg.trim().replace(",",".");
  if(body.action==="max")await db.prepare("INSERT INTO exercise_maxima(owner_email,exercise_key,kg) VALUES(?,?,?) ON CONFLICT(owner_email,exercise_key) DO UPDATE SET kg=excluded.kg").bind(owner,key,kg).run();
  else if(body.action==="set"){
   if(!Number.isInteger(body.setNumber)||body.setNumber<1||body.setNumber>exercise.sets)throw new Error("Numero serie non valido");
   if(typeof body.reps!=="string"||!/^\d+$/.test(body.reps)||Number(body.reps)<1||body.reps.length>6)throw new Error("Inserisci ripetizioni o secondi positivi");
   if(typeof body.note!=="string"||body.note.length>2000)throw new Error("Nota troppo lunga");
   await db.prepare(`INSERT INTO performed_sets(owner_email,exercise_id,exercise_key,exercise_name,plan_id,plan_name,week_id,week_name,day_name,set_number,kg,reps,note,recorded_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_email,exercise_id,set_number) DO UPDATE SET kg=excluded.kg,reps=excluded.reps,note=excluded.note,recorded_at=excluded.recorded_at`).bind(owner,exercise.id,key,exercise.name,exercise.plan_id,exercise.plan_name,exercise.week,exercise.week_name,exercise.day_name,body.setNumber,kg,body.reps,body.note,new Date().toISOString()).run();
  }else throw new Error("Operazione non valida");
  return Response.json({saved:true});
 }catch(e){return Response.json({error:e instanceof Error?e.message:"Errore"},{status:400});}
}
