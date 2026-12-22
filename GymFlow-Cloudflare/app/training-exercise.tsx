"use client";
import {useEffect,useState,type ReactNode} from "react";
import {calculateWeight} from "../lib/weight";
import {expandedAfterCompletionChange,isExerciseOpen} from "../lib/exercise-disclosure";
import type {SetLog} from "./api/training/route";
type WeightSource={kg:string;kind:"saved"|"calculated"|"base"};
type Data={max:string;current:SetLog[];previous:SetLog[];previousWeekName:string|null;previousSaved:(WeightSource&{weekName:string;dayName:string})|null;currentSavedWeight:WeightSource|null;hasEarlierWeeks:boolean;completed:boolean};
export default function TrainingExercise({id,sets,percentage,readOnly,notes,children}:{id:number;sets:number;percentage:number|null;readOnly:boolean;notes:string;children?:ReactNode}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[max,setMax]=useState(""),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState<boolean|null>(null);
 async function load(){const response=await fetch(`/api/training?exerciseId=${id}`,{cache:"no-store"});const value=await response.json() as Data&{error?:string};if(!response.ok)throw new Error(value.error);setData(value);setMax(value.max);}
 useEffect(()=>{let alive=true;void fetch(`/api/training?exerciseId=${id}`,{cache:"no-store"}).then(async r=>{const d=await r.json() as Data&{error?:string};if(!r.ok)throw new Error(d.error);if(alive){setData(d);setMax(d.max);}}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[id]);
 async function save(values:object){setBusy(true);setError("");try{const r=await fetch("/api/training",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({exerciseId:id,...values})});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error);await load();}catch(e){setError(e instanceof Error?e.message:"Salvataggio non riuscito");throw e;}finally{setBusy(false);}}
 // Default: open while not completed, closed once completed. Checking/unchecking sets it explicitly.
 const isOpen=isExerciseOpen(expanded,!!data?.completed);
 return <div className="training-exercise">
  {error&&<p role="alert" className="training-error">{error}</p>}
  {!data&&!error&&<p className="training-hint" role="status">Carico il peso precedente…</p>}
  {error&&!data&&<button className="secondary-button" onClick={()=>void load().then(()=>setError("")).catch(e=>setError(e.message))}>Riprova</button>}
  {data&&<div className="exercise-header-row">
   <label className={`exercise-completion ${data.completed?"is-completed":""}`}>
    <input type="checkbox" checked={data.completed} disabled={busy||readOnly} onChange={e=>{const checked=e.target.checked;setExpanded(expandedAfterCompletionChange(checked));void save({action:"complete",completed:checked}).catch(()=>setExpanded(null));}} />
    <span>{busy?"Salvataggio…":"Completato"}</span>
   </label>
   <button type="button" className="exercise-toggle" aria-expanded={isOpen} aria-controls={`exercise-body-${id}`} onClick={()=>setExpanded(!isOpen)}>{isOpen?"Nascondi dettagli":"Mostra dettagli"}</button>
  </div>}
  <div id={`exercise-body-${id}`} hidden={!isOpen}>
   {children}
   {data&&<>
   {notes&&<div className="notes"><span>✎ NOTE DELL’ESERCIZIO</span><p>{notes}</p></div>}
   <div className="shared-max"><label>Massimale condiviso (kg)<input disabled={busy||readOnly} inputMode="decimal" value={max} onChange={e=>setMax(e.target.value)}/></label>{!readOnly&&<button disabled={busy} className="secondary-button" onClick={()=>void save({action:"max",kg:max}).catch(()=>{})}>Salva massimale</button>}</div>
   {percentage!==null&&<p className="programmed-load">Carico da massimale: {calculateWeight(data.max,percentage)||"imposta il massimale"}</p>}
   <details><summary>Serie realmente eseguite <span>{data.current.length} / {sets}</span></summary>
    <p className="training-hint">Inserisci solo ciò che hai eseguito. Il carico previsto non viene registrato automaticamente.</p>
    {Array.from({length:sets},(_,i)=><SetForm key={`${id}-${i}-${data.current.find(s=>s.set_number===i+1)?.recorded_at??""}`} index={i+1} old={data.current.find(s=>s.set_number===i+1)} disabled={busy||readOnly} previousKg={data.previous.find(s=>s.set_number===i+1)?.kg??data.previous[data.previous.length-1]?.kg??data.previousSaved?.kg} save={save}/>)}
   </details>
   <div className="previous-weight-panel" aria-label="Peso precedente">
    <strong>Peso precedente</strong>
    {data.previous.length?<><p className="previous-weight-values">{data.previous.map(s=>`Serie ${s.set_number}: ${s.kg.replace(".",",")} kg × ${s.reps}`).join(" · ")}</p><small>Pesi realmente registrati · {data.previousWeekName} · {data.previous[0].day_name}</small></>:data.previousSaved?<><p className="previous-weight-values">{data.previousSaved.kg.replace(".",",")} kg</p><small>{data.previousSaved.kind==="calculated"?"Carico calcolato salvato":data.previousSaved.kind==="base"?"Carico base salvato":"Carico salvato nella scheda"} · {data.previousSaved.weekName} · {data.previousSaved.dayName}</small><p className="training-hint">Questo valore proviene dalla scheda; non è una serie eseguita registrata.</p></>:<p className="training-hint">{data.hasEarlierWeeks?"Nessun peso precedente salvato per questo esercizio nella stessa giornata.":"Questa è la prima settimana della scheda: non esiste ancora una settimana precedente."}</p>}
    {data.currentSavedWeight&&<p className="training-hint">Carico salvato per questa settimana: <strong>{data.currentSavedWeight.kg.replace(".",",")} kg</strong></p>}
   </div>
   </>}
  </div>
 </div>;
}
function SetForm({index,old,disabled,previousKg,save}:{index:number;old?:SetLog;disabled:boolean;previousKg?:string;save:(value:object)=>Promise<void>}){
 const [kg,setKg]=useState(old?.kg??""),[reps,setReps]=useState(old?.reps??""),[note,setNote]=useState(old?.note??"");
 return <form className="performed-form" onSubmit={e=>{e.preventDefault();void save({action:"set",kg,reps,note,setNumber:index}).catch(()=>{});}}><strong>Serie {index}{old?" · salvata":""}</strong><div className="performed-fields"><label>Kg reali<input required disabled={disabled} inputMode="decimal" value={kg} onChange={e=>setKg(e.target.value)}/></label><label>Ripetizioni / secondi<input required disabled={disabled} inputMode="numeric" value={reps} onChange={e=>setReps(e.target.value)}/></label><label>Nota<input disabled={disabled} value={note} onChange={e=>setNote(e.target.value)}/></label></div>{previousKg&&<button disabled={disabled} className="secondary-button" type="button" onClick={()=>setKg(previousKg)}>Usa peso precedente ({previousKg.replace(".",",")} kg)</button>} <button disabled={disabled} className="secondary-button" type="submit">{old?"Aggiorna serie":"Salva serie"}</button></form>;
}
