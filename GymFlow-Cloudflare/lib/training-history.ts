import {calculateWeight} from "./weight";
import {exerciseKey} from "./pdf-plan";
export function dayKey(value:string){
 const cleaned=value.normalize("NFKC").trim().toLocaleLowerCase("it").replace(/\s+/g," ");
 const match=cleaned.match(/^(?:(?:allenamento|giornata|giorno)\s*[:\-]?\s*)?([a-z])$/);
 return match?match[1]:cleaned;
}
export type SavedWeight={kg:string;kind:"saved"|"calculated"|"base"};
export function savedWeight(row:{weight:string;base_weight:string;weight_percentage:number|null}):SavedWeight|null{
 const weight=row.weight?.trim()??"";
 if(/^\d+(?:[.,]\d+)?\s*(?:kg)?$/i.test(weight))return {kg:weight.replace(/\s*kg$/i,"").replace(",","."),kind:row.base_weight&&row.weight_percentage!==null?"calculated":"saved"};
 const base=row.base_weight?.trim()??"";
 if(!base)return null;
 if(row.weight_percentage!==null){const calculated=calculateWeight(base,row.weight_percentage);return calculated?{kg:calculated.replace(/\s*kg$/i,"").replace(",","."),kind:"calculated"}:null;}
 return /^\d+(?:[.,]\d+)?$/.test(base)?{kg:base.replace(",","."),kind:"base"}:null;
}
export function matchesExercise(name:string,day:string,targetName:string,targetDay:string){return exerciseKey(name)===exerciseKey(targetName)&&dayKey(day)===dayKey(targetDay);}
