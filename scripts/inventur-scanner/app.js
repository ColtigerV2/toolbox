"use strict";
const $=id=>document.getElementById(id);
const key="inventur-scanner-v1";
let state={rows:[],found:[]};
let reader,open=false,generation=0;
const notice=t=>$("notice").textContent=t;
function save(){
  try {localStorage.setItem(key,JSON.stringify(state));return true;}
  catch {notice("Der Browser speichert nicht dauerhaft. Vor dem Schließen die Funde kopieren oder drucken.");return false;}
}
try {
  const a=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(a?.rows)&&Array.isArray(a?.found))state=a;
} catch {}
function msg(kind,title,body){
 $("result").dataset.kind=kind;$("resultTitle").textContent=title;$("resultText").textContent=body;
}
function paper(row){return "Seite "+row.page+", Druckzeile "+row.line;}
function listItem(row,done){
 const li=document.createElement("li"), bold=document.createElement("strong"), meta=document.createElement("div");
 bold.className="barcode";bold.textContent=(done?"□ ":"")+row.charge;
 meta.className="tag";meta.textContent=paper(row)+" · "+row.place+" · "+row.mat+" "+row.name;
 li.append(bold,meta);return li;
}
function render(){
 const ids=new Set(state.found);
 const ordered=[...state.rows].sort((a,b)=>a.page-b.page||a.line-b.line);
 const found=ordered.filter(r=>ids.has(r.charge));
 const pending=ordered.filter(r=>!ids.has(r.charge));
 $("totals").textContent=state.rows.length?found.length+" von "+ordered.length+" gefunden":"0 Funde";
 $("listState").textContent=ordered.length?ordered.length+" Positionen geladen":"Noch keine Liste geladen";
 $("setupHint").textContent=ordered.length?"Charge und Funde bleiben in diesem Browser. Kein SAP-Zugriff.":"Einmal die mitgelieferte CSV auswählen. Die Daten bleiben im Browser.";
 $("importLabel").textContent=ordered.length?"Liste wechseln":"Lagerspiegel laden";
 $("start").disabled=!ordered.length||open;$("lookup").disabled=!ordered.length;
 $("undo").disabled=!found.length;$("print").disabled=!found.length;$("copy").disabled=!found.length;
 $("foundTitle").textContent="Gefunden ("+found.length+")";$("openTitle").textContent="Noch offen ("+pending.length+")";
 $("foundList").replaceChildren(...found.map(r=>listItem(r,true)));
 $("openList").replaceChildren(...pending.map(r=>listItem(r,false)));
 return found;
}
function process(raw){
 notice("");
 const x=Inventory.classify(state.rows,state.found,raw);
 if(x.kind==="invalid"){
   msg("invalid","Charge prüfen","Erwartet werden 10 Ziffern, einschließlich der führenden Nullen.");
 } else if(x.kind==="missing"){
   msg("missing","Nicht auf der Liste",x.charge+" · Nicht automatisch abhaken.");
 } else {
   const r=x.row, description=r.name+" · "+r.place+" · "+paper(r)+" · "+r.charge;
   if(x.kind==="hit"){state.found.push(x.charge);const stored=save();msg("hit",stored?"Treffer · gemerkt":"Treffer · nur in dieser Sitzung",description);}
   else msg("repeat","Schon gefunden",description);
 }
 render();
}
function stop(){
 open=false;generation++;
 if(reader){try{reader.reset();}catch{}reader=null;}
 const v=$("video");for(const t of v.srcObject?.getTracks?.()||[])t.stop();v.srcObject=null;
 $("live").hidden=true;$("start").hidden=false;render();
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
$("file").addEventListener("change",async e=>{
 const file=e.target.files[0];e.target.value="";if(!file)return;
 try {
   if(file.size>2000000)throw new Error("Die Datei ist zu groß.");
   const rows=Inventory.parseList(await file.text());
   const same=JSON.stringify(rows)===JSON.stringify(state.rows);
   if(!same&&state.found.length&&!window.confirm("Andere Liste laden und bisherige Funde verwerfen? Kopiere oder drucke sie zuerst, falls du sie noch brauchst."))return;
   stop();state={rows,found:same?state.found:[]};notice("");save();render();
   msg("idle","Bereit","Barcode scannen oder Charge eingeben.");
 }catch(e){msg("invalid","Liste nicht geladen",e.message);}
});
$("undo").addEventListener("click",()=>{
 const previous=state.found.pop();if(!previous)return;
 notice("");save();render();msg("idle","Fund zurückgenommen",previous+" ist wieder offen.");
});
$("print").addEventListener("click",()=>{
 const d=$("foundSection"),was=d.open;d.open=true;window.addEventListener("afterprint",()=>{d.open=was;},{once:true});window.print();
});
$("copy").addEventListener("click",async()=>{
 const s=render().map(r=>paper(r)+" | "+r.charge+" | "+r.place+" | "+r.name).join("\n");if(!s)return;
 try{await navigator.clipboard.writeText(s);notice("Papierabgleich kopiert.");}
 catch{notice("Kopieren ist in diesem Browser nicht verfügbar. Bitte „Drucken / PDF“ nutzen.");}
});
render();if(state.rows.length)msg("idle","Bereit","Barcode scannen oder Charge eingeben.");
