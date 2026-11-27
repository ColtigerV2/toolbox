(function(root){
  const parseCharge = text => String(text ?? "").trim().replace(/^\*(\d{10})\*$/,"$1");
  function parseList(src){
    const lines=src.replace(/^\uFEFF/,"").split(/\r?\n/).filter(line=>line.trim());
    if(lines.shift()?.trim()!=="Charge;Lagerplatz;Materialnr.;Materialkurztext;Papierseite;Druckzeile")throw new Error("Bitte die vorbereitete Lagerspiegel-CSV auswählen.");
    const seen=new Set();
    const rows=lines.map((line,i)=>{
      const f=line.match(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g);
      if(!f || f.length!==6 || f.join("")!==line)throw new Error("CSV-Zeile "+(i+2)+" ist nicht lesbar.");
      const [charge,place,mat,name,page,lineNum]=f.map((x,j)=>{x=j?x.slice(1):x;return x.startsWith('"')?x.slice(1,-1).replace(/""/g,'"'):x;});
      if(!/^\d{10}$/.test(charge)||!place||!/^\d+$/.test(page)||!/^\d+$/.test(lineNum))throw new Error("Ungültige Zeile "+(i+2)+".");
      if(seen.has(charge))throw new Error("Charge "+charge+" kommt mehrfach vor. Liste zuerst prüfen.");
      seen.add(charge);
      return {charge,place,mat,name,page:+page,line:+lineNum};
    });
    if(!rows.length)throw new Error("Die Liste ist leer.");
    return rows;
  }
  function classify(rows,found,raw){
    const charge=parseCharge(raw);
    if(!/^\d{10}$/.test(charge))return {kind:"invalid",charge};
    const row=rows.find(r=>r.charge===charge);
    if(!row)return {kind:"missing",charge};
    return {kind:found.includes(charge)?"repeat":"hit",charge,row};
  }
  root.Inventory={parseList,classify};
})(globalThis);
