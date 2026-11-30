"use strict";
const $=id=>document.getElementById(id);
const key="inventur-scanner-v2";
const blank=rows=>({rows,counts:{},additions:[],legacy:[]});
let state=blank([]), history=[], selected=null;
let reader,open=false,generation=0;
const notice=t=>$("notice").textContent=t;
const qty=(s,c)=>s.counts[c] ?? null;
const getRow=c=>state.rows.find(r=>r.charge===c);
function save(){
  try {localStorage.setItem(key,JSON.stringify(state));}
  catch {notice("Der Browser speichert nicht dauerhaft. Liste vor dem Schließen kopieren oder drucken.");}
}
try {
  const a=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(a?.rows)&&a.counts&&Array.isArray(a.additions)&&Array.isArray(a.legacy))state=a;
  else {
    const old=JSON.parse(localStorage.getItem("inventur-scanner-v1"));
    if(Array.isArray(old?.rows)&&Array.isArray(old?.found))state={...blank(old.rows),legacy:old.found};
  }
} catch {}
function msg(kind,title,body){
 $("result").dataset.kind=kind;$("resultTitle").textContent=title;$("resultText").textContent=body;
}
function paper(row){return "Seite "+row.page+", Druckzeile "+row.line;}
function controls(){
 const loaded=state.rows.length>0;
 $("listState").textContent=loaded?state.rows.length+" Positionen geladen":"Noch keine Liste geladen";
 $("importLabel").textContent=loaded?"Liste wechseln":"Lagerspiegel laden";
 $("start").disabled=!loaded||open;$("lookup").disabled=!loaded;
 $("undo").disabled=!history.length;$("print").disabled=!loaded;$("copy").disabled=!loaded;
 $("legacy").hidden=!state.legacy.some(c=>qty(state,c)===null);
}
function select(charge){
 selected=charge;
 $("resultQty").hidden=!charge;$("editQty").disabled=!charge;
 $("editQty").value=charge?(qty(state,charge)??""):"";
}
function formatQty(n){return n===null?"–":String(n);}
function inputQty(field,c){
 const raw=field.value.trim();
 const n=raw===""?null:Number(raw);
 if(raw!==""&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(n))){
   field.value=qty(state,c)??"";notice("Bitte eine ganze Stückzahl ab 0 eingeben.");return false;
 }
 notice("");put(c,n);
 return true;
}
function rowItem(row,extra=false){
 const li=document.createElement("li"), info=document.createElement("div"), bold=document.createElement("strong"), meta=document.createElement("div"), amount=document.createElement("div"), input=document.createElement("input"), printed=document.createElement("span");
 li.className="stock-row";
 bold.className="barcode";bold.textContent=row.charge;
 meta.className="tag";meta.textContent=extra?(row.name||""):[row.mat,row.name,paper(row),row.place].filter(Boolean).join(" · ");
 info.append(bold);
 input.type="text";input.inputMode="numeric";input.pattern="[0-9]*";input.autocomplete="off";input.placeholder="–";
 input.id="count-"+row.charge;input.value=qty(state,row.charge)??"";
 input.setAttribute("aria-label","Stückzahl für "+row.charge);
 input.addEventListener("change",()=>inputQty(input,row.charge));
 input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();input.blur();}});
 printed.id="print-"+row.charge;printed.className="printQty";printed.textContent=formatQty(qty(state,row.charge))+" Stk.";
 amount.className="amount";
 const unit=document.createElement("span");unit.className="unit";unit.textContent="Stk.";
 amount.append(input,unit,printed);
 if(extra){
   const name=document.createElement("input");name.type="text";name.maxLength=120;name.className="newName";name.placeholder="Bezeichnung (optional)";name.value=row.name;
   name.setAttribute("aria-label","Bezeichnung für "+row.charge);
   name.addEventListener("change",()=>{const v=name.value.trim();if(v!==row.name){row.name=v;meta.textContent=v;save();}});
   info.append(name);
   const remove=document.createElement("button");remove.type="button";remove.className="remove";remove.textContent="Entfernen";
   remove.setAttribute("aria-label","Neuen Artikel "+row.charge+" entfernen");
   remove.addEventListener("click",()=>put(row.charge,null,{remove:true}));
   amount.append(remove);
 }
 info.append(meta);li.append(info,amount);return li;
}
function render(){
 controls();
 $("stockList").replaceChildren(...state.rows.map(r=>rowItem(r)));
 drawAdditions();
}
function drawAdditions(){
 $("newList").replaceChildren(...state.additions.map(r=>rowItem(r,true)));
 $("noNew").hidden=state.additions.length>0;
}
function updateQty(c){
 const el=$("count-"+c), n=qty(state,c);
 if(el)el.value=n??"";
 const printed=$("print-"+c);if(printed)printed.textContent=formatQty(n)+" Stk.";
 if(selected===c)$("editQty").value=n??"";
}
function put(c,n,{remove=false}={}){
 const old=qty(state,c), i=state.additions.findIndex(r=>r.charge===c), r=state.additions[i];
 const fresh=!getRow(c)&&!r;
 if(fresh&&n===null)return;
 if(!fresh&&!remove&&old===n){updateQty(c);return;}
 history.push({c,old,added:fresh,removed:remove?{i,r}:null});
 if(fresh)state.additions.push({charge:c,name:""});
 if(remove)state.additions.splice(i,1);
 if(n===null)delete state.counts[c];else state.counts[c]=n;
 save();if(fresh||remove)drawAdditions();
 if(remove&&selected===c){select(null);msg("idle","Artikel entfernt",c);}
 updateQty(c);controls();
}
function process(raw){
 notice("");
 const x=Inventory.classify(state.rows,[],raw);
 if(x.kind==="invalid"){
   select(null);msg("invalid","Charge prüfen","Erwartet werden 10 Ziffern, einschließlich der führenden Nullen.");return;
 }
 const c=x.charge, r=x.row, existing=r||state.additions.some(a=>a.charge===c), was=qty(state,c);
 if(was===null)put(c,1);
 select(c);
 const description=r?[c,r.name,paper(r)].filter(Boolean).join(" · "):c+" · Unter „Neu dazu“.";
 if(was!==null)msg("hit","Stückzahl bereits erfasst",description+" · Bei Bedarf die Zahl ändern.");
 else msg(r?"hit":"missing",existing?"Stückzahl erfasst":"Neu dazu",description);
}
function stop(){
 open=false;generation++;
 if(reader){try{reader.reset();}catch{}reader=null;}
 const v=$("video");for(const t of v.srcObject?.getTracks?.()||[])t.stop();if(v.srcObject)v.srcObject=null;
 $("live").hidden=true;$("start").hidden=false;$("start").disabled=!state.rows.length;
}
$("start").addEventListener("click",async()=>{
 if(open||!state.rows.length)return;
 notice("");
 if(!navigator.mediaDevices?.getUserMedia||!window.ZXing){msg("invalid","Kamera nicht verfügbar","Die Seite direkt in Safari öffnen und Kamerazugriff erlauben. Alternativ die Charge einfügen.");return;}
 const id=++generation;
 open=true;$("start").hidden=true;$("live").hidden=false;$("cameraState").textContent="Kamera wird geöffnet …";
 try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}});
   if(id!==generation){for(const t of stream.getTracks())t.stop();return;}
   const Z=window.ZXing, hints=new Map();
   hints.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.CODE_39,Z.BarcodeFormat.CODE_128,Z.BarcodeFormat.ITF,Z.BarcodeFormat.CODE_93,Z.BarcodeFormat.CODABAR,Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8]);
   reader=new Z.BrowserMultiFormatReader(hints,130);
   $("cameraState").textContent="Striche quer zur grünen Linie halten.";
   await reader.decodeFromStream(stream,$("video"),(result)=>{
      if(!result||id!==generation)return;
      const raw=result.getText();stop();process(raw);
   });
 }catch(e){
   if(id!==generation)return;
   stop();msg("invalid","Kamera nicht verfügbar","Kamerazugriff in Safari erlauben oder die Charge einfügen.");
 }
});
$("stop").addEventListener("click",stop);
window.addEventListener("pagehide",stop);
$("manual").addEventListener("submit",e=>{e.preventDefault();if(!state.rows.length)return;stop();process($("code").value);$("code").value="";$("code").blur();});
$("qtyForm").addEventListener("submit",e=>{e.preventDefault();if(selected&&inputQty($("editQty"),selected))$("editQty").blur();});
$("file").addEventListener("change",async e=>{
 const file=e.target.files[0];e.target.value="";if(!file)return;
 try {
   if(file.size>2000000)throw new Error("Die Datei ist zu groß.");
   const rows=Inventory.parseList(await file.text());
   const same=JSON.stringify(rows)===JSON.stringify(state.rows);
   if(!same&&(Object.keys(state.counts).length||state.additions.length||state.legacy.length)&&!window.confirm("Andere Liste laden und bisherige Stückzahlen und neue Artikel verwerfen? Sichere sie bei Bedarf zuerst."))return;
   stop();select(null);if(!same){state=blank(rows);history=[];}
   notice("");save();render();msg("idle","Bereit","Barcode scannen oder Charge eingeben.");
 }catch(e){select(null);msg("invalid","Liste nicht geladen",e.message);}
});
$("undo").addEventListener("click",()=>{
 const h=history.pop();if(!h)return;
 const {c,old,added,removed}=h;
 if(added)state.additions=state.additions.filter(r=>r.charge!==c);
 if(removed)state.additions.splice(removed.i,0,removed.r);
 if(old===null)delete state.counts[c];else state.counts[c]=old;
 notice("");save();if(added||removed)drawAdditions();
 if(added&&selected===c)select(null);
 updateQty(c);controls();msg("idle","Letzte Stückzahländerung rückgängig",c);
});
$("print").addEventListener("click",()=>window.print());
$("copy").addEventListener("click",async()=>{
 const field=s=>String(s??"").replace(/[\t\r\n]+/g," ");
 const row=(...a)=>a.map(field).join("\t");
 const s=[row("Charge","Materialnr.","Bezeichnung","Lagerplatz","Papierseite","Druckzeile","Gezählt (Stk.)"),
   ...state.rows.map(r=>row(r.charge,r.mat,r.name,r.place,r.page,r.line,qty(state,r.charge))),
   "", "Neu dazu", ...state.additions.map(r=>row(r.charge,"",r.name,"","","",qty(state,r.charge)))].join("\n");
 try{await navigator.clipboard.writeText(s);notice("Inventurliste kopiert.");}
 catch{notice("Kopieren ist in diesem Browser nicht verfügbar. Bitte „Drucken / PDF“ nutzen.");}
});
render();if(state.rows.length)msg("idle","Bereit","Barcode scannen oder Charge eingeben.");
