if(typeof L==='undefined'||typeof ZPQuality==='undefined'){
 const el=document.getElementById('notice');el.hidden=false;
 document.getElementById('ntext').textContent='Kartenbibliothek nicht geladen. Internetverbindung prüfen und App neu laden.';
 document.getElementById('nretry').onclick=()=>location.reload();
}else{
const Q=ZPQuality;
const NPL='https://geodienste.ch/db/npl_nutzungsplanung_v1_2_0/deu';
const AV='https://geodienste.ch/db/av_0/deu';
const GA='https://wms.geo.admin.ch/';
const HOME=[47.7013,8.5537];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const desk=matchMedia('(min-width:900px)');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

// JSON holen; Serverfehler, unerwartete Antworten und Zeitüberschreitung gelten als Fehler, nie als «nichts gefunden»
const get=async(url,parent)=>{
 const c=new AbortController(),abort=()=>c.abort(),t=setTimeout(abort,30000);
 if(parent?.aborted)abort();else parent?.addEventListener('abort',abort,{once:true});
 try{const r=await fetch(url,{signal:c.signal});if(!r.ok)throw new Error('Fehler '+r.status);return await r.text()}
 catch(e){throw e.name==='AbortError'?new Error(parent?.aborted?'Abfrage ersetzt':'Zeitüberschreitung'):e instanceof TypeError?Object.assign(new Error('Verbindung blockiert oder unterbrochen'),{blocked:true}):e}
 finally{clearTimeout(t);parent?.removeEventListener('abort',abort)}
};
const getList=async(url,key,signal)=>{
 const t=await get(url,signal);let j;
 try{j=JSON.parse(t)}catch(e){throw new Error('unerwartete Antwort')}
 if(!Array.isArray(j?.[key]))throw new Error('unerwartete Antwort');
 return j[key];
};

// ── Karte ──
const map=L.map('map',{zoomControl:false,zoomAnimation:!reduce}).setView(HOME,16);
map.attributionControl.setPrefix(false);
if(!desk.matches)map.attributionControl.setPosition('topleft');
const tileOptions={keepBuffer:1,updateWhenIdle:true,updateWhenZooming:false};
const swt=id=>L.tileLayer('https://wmts.geo.admin.ch/1.0.0/'+id+'/default/current/3857/{z}/{x}/{y}.jpeg',{...tileOptions,maxZoom:20,maxNativeZoom:19,attribution:'© swisstopo'});
const BASES={grau:swt('ch.swisstopo.pixelkarte-grau'),farbe:swt('ch.swisstopo.pixelkarte-farbe'),luft:swt('ch.swisstopo.swissimage')};
let base=BASES.grau;

// [id, Gruppe, Titel, Dienst, Layer, an, Legende, deckend]
const CAT=[
 ['grund','Zonenplan','Grundnutzung (Zonen)',NPL,'grundnutzung',1,1,0],
 ['ueb','Zonenplan','Überlagerungen (Flächen)',NPL,'ueberlagernde_nutzungsplaninhalte_flaechenbezogene_festlegungen',1,1,0],
 ['lin','Zonenplan','Überlagerungen (Linien)',NPL,'ueberlagernde_nutzungsplaninhalte_linienbezogene_festlegungen',0,1,0],
 ['pkt','Zonenplan','Überlagerungen (Punkte)',NPL,'ueberlagernde_nutzungsplaninhalte_punktbezogene_festlegungen',0,1,0],
 ['lie','Vermessung','Parzellen mit Nummern',AV,'Liegenschaften',1,0,1],
 ['bb','Vermessung','Gebäude / Bodenbedeckung',AV,'Bodenbedeckung',0,0,1],
 ['adr','Vermessung','Gebäudeadressen',AV,'Gebaeudeadressen',0,0,1],
 ['gem','Vermessung','Gemeindegrenzen',GA,'ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill',1,0,1],
 ['heiz','Energie','Energiequelle Heizung (GWR)',GA,'ch.bfs.gebaeude_wohnungs_register_waermequelle_heizung',0,1,0],
 ['co2','Energie','CO₂-Ausstoss Gebäude',GA,'ch.bafu.klima-co2_ausstoss_gebaeude',0,1,0]
];
const lyr={};
CAT.forEach(c=>{lyr[c[0]]=L.tileLayer.wms(c[3],{...tileOptions,layers:c[4],format:'image/png',transparent:true,version:'1.3.0',opacity:c[7]?1:.7,maxZoom:20,
 attribution:c[3]===GA?'© Bund / geo.admin.ch':'Kanton SH / geodienste.ch'})});
const legendUrl=(url,name)=>url===GA?'https://api3.geo.admin.ch/static/images/legends/'+name+'_de.png'
 :url+'?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetLegendGraphic&FORMAT=image/png&SLD_VERSION=1.1.0&LAYER='+name;
const legendAlt=name=>GA+'?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetLegendGraphic&FORMAT=image/png&SLD_VERSION=1.1.0&LANG=de&LAYER='+name;

// Auch ausgefallene Grundkarten werden ausdrücklich gemeldet.
const layerIndex={...lyr,base_grau:BASES.grau,base_farbe:BASES.farbe,base_luft:BASES.luft};
const labels={...Object.fromEntries(CAT.map(c=>[c[0],c[2]])),base_grau:'Karte grau',base_farbe:'Karte farbig',base_luft:'Luftbild'};
let failed=new Set();
const health=Q.layerHealth(ids=>{failed=new Set(ids);$('notice').hidden=!failed.size;
 if(failed.size)$('ntext').textContent='Karte unvollständig. Nicht geladen: '+[...failed].map(id=>labels[id]).join(', ');
});
Object.entries(layerIndex).forEach(([id,layer])=>layer.on('loading',()=>health.loading(id)).on('tileerror',()=>health.error(id))
 .on('load',()=>health.loaded(id)).on('remove',()=>health.remove(id)));
$('nretry').addEventListener('click',()=>[...failed].forEach(id=>layerIndex[id].redraw()));
base.addTo(map);

// Grundnutzung nach Bundesmodell, Farben wie in der Legende des Kartendienstes [Code, Name, Farbe, gestrichelt]
const ZT=[['Bauzonen',[[11,'Wohnzonen','#ffa602'],[12,'Arbeitszonen','#cc99ff'],[13,'Mischzonen','#f5a59f'],[14,'Zentrumszonen','#d9b399'],[15,'Zonen für öffentliche Nutzungen','#8c8c8c'],[16,'Eingeschränkte Bauzonen','#80ff34'],[17,'Tourismus- und Freizeitzonen','#ff99fe'],[18,'Verkehrszonen innerhalb der Bauzonen','#cccccc'],[19,'Weitere Bauzonen','#e0d4ff']]],
 ['Landwirtschaft',[[21,'Allgemeine Landwirtschaftszonen','#dbffe0'],[22,'Speziallandwirtschaftszonen','#e0f294'],[23,'Rebbauzonen','#bfff66'],[29,'Weitere Landwirtschaftszonen','#bfff66',1]]],
 ['Schutzzonen',[[31,'Schutzzonen für Lebensräume und Landschaften','#49d2a5'],[32,'Zonen für Gewässer und ihre Ufer','#98f2ff'],[39,'Weitere Schutzzonen ausserhalb der Bauzonen','#49d2a5',1]]],
 ['Weitere',[[41,'Zonen für Kleinsiedlung','#f2cc73'],[42,'Verkehrsflächen',''],[43,'Reservezonen nach Art. 18 Abs. 2 RPG','#e6e6e6'],[44,'Wald','#4db301'],[49,'Weitere Zonen nach Art. 18 Abs. 1 RPG','#ccffff']]]];
const ZALL=ZT.flatMap(g=>g[1]);
// Überlagerungen (Flächen): schraffiert, waagrecht liniert, umrandet oder gestrichelt umrandet
const ZU=[[51,'Ortsbildschutzzonen','#855f49','schraff'],[52,'Schutzzonen für Lebensräume und Landschaften','#4cd2a6','schraff'],[53,'Gefahrenzonen','#1aabe7','linien'],[59,'Weitere überlagernde Nutzungszonen nach Art. 18 Abs. 1 RPG','#7035db','schraff'],
 [61,'Bereiche rechtsgültiger Sondernutzungspläne','#000000','rand'],[62,'Bereiche mit Sondernutzungsplanpflicht','#4cff73','rand'],[63,'Bereiche einer späteren Erschliessungsetappe','#000000','strich'],[69,'Weitere flächenbezogene Festlegungen','#ff00ff','rand']];
const sqs={schraff:c=>'background:repeating-linear-gradient(135deg,'+c+' 0 2px,#fff 2px 7px)',linien:c=>'background:repeating-linear-gradient(0deg,#fff 0 5px,'+c+' 5px 7px)',
 rand:c=>'background:#fff;box-shadow:none;border:3px solid '+c,strich:c=>'background:#fff;box-shadow:none;border:3px dashed '+c};
const sq=z=>'<span class="sq'+(z[3]===1?' d':z[2]?'':' e')+'"'+(z[2]?' style="'+(sqs[z[3]]?sqs[z[3]](z[2]):'background:'+z[2])+'"':'')+' aria-hidden="true"></span>';
// Linien und Punkte: Reihenfolge, Farben und Symbolformen nach der WMS-Legende.
const ZL=[[71,'Baulinien','#ff0000','lineDash'],[79,'Weitere linienbezogene Festlegungen','#ff00ff','line']];
const ZP=[[81,'Naturobjekte','#00e600','circle'],[82,'Kulturobjekte','#ff0000','square'],[89,'Weitere punktbezogene Festlegungen','#ff99ff','triangle']];
const overlayLegends={ueb:ZU,lin:ZL,pkt:ZP};
const legendSymbol=z=>{
 const color=z[2],type=z[3];
 const symbols={
  lineDash:'<path d="M3 19 L9 5 L15 19 L21 5" fill="none" stroke="'+color+'" stroke-width="1.8" stroke-dasharray="4 2" stroke-linecap="round"/>',
  line:'<path d="M3 19 L9 5 L15 19 L21 5" fill="none" stroke="'+color+'" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>',
  circle:'<circle cx="12" cy="12" r="3.5" fill="'+color+'" stroke="#777" stroke-width=".7"/>',
  square:'<rect x="8.5" y="8.5" width="7" height="7" fill="'+color+'" stroke="#777" stroke-width=".7"/>',
  triangle:'<path d="M12 8 L16 15 H8 Z" fill="'+color+'" stroke="#777" stroke-width=".7"/>'
 };
 return symbols[type]?'<svg class="sq" style="background:#fff" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+symbols[type]+'</svg>':sq(z);
};
const lgRow=z=>'<div class="lgr">'+legendSymbol(z)+'<span class="n">'+z[1]+'</span><span class="k">'+z[0]+'</span></div>';
const ZLEG='<div id="lgview" aria-live="polite"></div><details id="lgall"><summary>Alle Zonentypen</summary>'+ZT.map(g=>'<div class="lgh">'+g[0]+'</div>'+g[1].map(lgRow).join('')).join('')+'</details>';
// Zonen im Kartenausschnitt erkennen. Bei einem Fehler bleibt die vollständige Legende manuell erreichbar.
let sn=0,scanController=null;
const cancelScan=()=>{++sn;if(scanController)scanController.abort();scanController=null};
const scan=async()=>{
 cancelScan();if(cur!=='ebenen'||!on('grund'))return;
 const n=sn,c=scanController=new AbortController(),t=setTimeout(()=>c.abort(),15000);
 try{
  const b=map.getBounds(),p=map.options.crs,a=p.project(b.getSouthWest()),e=p.project(b.getNorthEast()),z=map.getSize(),k=Math.min(1,900/Math.max(z.x,z.y)),W=Math.round(z.x*k),h=Math.round(z.y*k);
  const r=await fetch(NPL+'?'+new URLSearchParams({SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:'grundnutzung',STYLES:'',FORMAT:'image/png',TRANSPARENT:'false',CRS:'EPSG:3857',BBOX:[a.x,a.y,e.x,e.y].join(','),WIDTH:W,HEIGHT:h}),{signal:c.signal});
  if(!r.ok)throw new Error(r.status);
  const im=await createImageBitmap(await r.blob()),cv=document.createElement('canvas');cv.width=W;cv.height=h;const x=cv.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);im.close?.();
  const d=x.getImageData(0,0,W,h).data,cnt=new Map();for(let i=0;i<d.length;i+=4){const q=d[i]<<16|d[i+1]<<8|d[i+2];cnt.set(q,(cnt.get(q)||0)+1)}
  const hit=ZALL.filter(z=>{if(!z[2])return false;const v=parseInt(z[2].slice(1),16);let m=0;for(const [q,f] of cnt)if(Math.abs((q>>16)-(v>>16))<7&&Math.abs((q>>8&255)-(v>>8&255))<7&&Math.abs((q&255)-(v&255))<7)m+=f;return m>=25});
  if(n!==sn)return;if(!hit.length)throw new Error('keine Farbe erkannt');
  $('lgview').innerHTML='<div class="lgh">Im Kartenausschnitt erkannt</div>'+hit.map(lgRow).join('');
 }catch(e){if(n===sn){$('lgview').innerHTML='<div class="lgh">Zonentypen im Kartenausschnitt nicht ermittelt.</div>'}}finally{clearTimeout(t);if(scanController===c)scanController=null}
};
// Ebenenliste: Schalter, Legende direkt unter der eingeschalteten Ebene
const groups=[...new Set(CAT.map(c=>c[1]))];
$('layers').innerHTML=groups.map(g=>'<h2>'+g+'</h2><div class="list">'+CAT.filter(c=>c[1]===g).map(c=>
 '<div><label class="row"><span class="t">'+c[2]+'</span><input type="checkbox" class="sw" id="c_'+c[0]+'"'+(c[5]?' checked':'')+'></label>'+
 (c[6]?'<div class="leg" id="l_'+c[0]+'" hidden></div>':'')+'</div>').join('')+'</div>').join('');
const on=id=>$('c_'+id).checked;
const sync=()=>{
 CAT.forEach(c=>{
  on(c[0])?lyr[c[0]].addTo(map):map.removeLayer(lyr[c[0]]);
  const l=$('l_'+c[0]);if(!l)return;
  l.hidden=!on(c[0]);
  if(!on(c[0])||l.firstChild)return;
  l.innerHTML=c[0]==='grund'?ZLEG:overlayLegends[c[0]]?'<details><summary>Legende</summary>'+overlayLegends[c[0]].map(lgRow).join('')+'</details>':'<details><summary>Legende</summary><img alt="Legende '+c[2]+'" loading="lazy" src="'+legendUrl(c[3],c[4])+'"'+'></details>';
  if(c[3]===GA){const img=l.querySelector('img');if(img)img.addEventListener('error',()=>{img.src=legendAlt(c[4])},{once:true})}
 });
 const ga=CAT.filter(c=>on(c[0])&&c[3]===GA&&c[0]!=='gem').map(c=>c[4]);
 $('galink').href='https://map.geo.admin.ch/?lang=de&swisssearch=L%C3%B6hningen'+(ga.length?'&layers='+ga.join(','):'');
};
$('layers').addEventListener('change',e=>{sync();if(e.target.id==='c_grund')scan()});
document.querySelectorAll('#bases button').forEach(b=>b.addEventListener('click',()=>{
 map.removeLayer(base);base=BASES[b.dataset.b].addTo(map);base.bringToBack();
 document.querySelectorAll('#bases button').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'));
}));
$('op').addEventListener('input',e=>{
 $('opvalue').textContent=e.target.value+' %';
 CAT.forEach(c=>{if(c[3]===NPL)lyr[c[0]].setOpacity(1-e.target.value/100)});
});

// ── Sheet (Federphysik nach Apple: Drawer damping 0.8, response 0.3) ──
const sheet=$('sheet');
let H=0,DET=[],y=0,v=0,raf=0,at=0,cur='suche';
sync();map.on('moveend',scan);
const layout=()=>{
 H=sheet.offsetHeight;
 sheet.style.setProperty('--sheet-header',$('grab').offsetHeight+'px');
 // Griff und Suchfeld, dazu der Bereich des Home-Balkens
 const peek=$('grab').offsetHeight+18+Math.max(0,parseFloat(getComputedStyle($('body')).paddingBottom)-28||0);
 DET=[Math.max(0,H-peek),Math.max(0,H-innerHeight*.52),0];
};
const set=n=>{y=n;sheet.style.transform='translate3d(0,'+n+'px,0)';sheet.style.setProperty('--sheet-offset',n+'px')};
// Ohne Schwung kritisch gedämpft (kein Nachfedern), nach einem Wurf leicht federnd. Beim Umlenken bleibt das aktuelle Tempo erhalten.
const spring=(target,vel=v,damping=1,response=.35)=>{
 cancelAnimationFrame(raf);
 if(reduce||desk.matches){v=0;set(target);return}
 const k=(2*Math.PI/response)**2,c=4*Math.PI*damping/response;v=vel;let last=0;
 const step=t=>{
  let dt=last?Math.min(.05,Math.max(0,(t-last)/1000)):1/60;last=t;let p=y;
  for(;dt>0;dt-=.004){const h=Math.min(dt,.004);v+=(-k*(p-target)-c*v)*h;p+=v*h}
  set(p);if(Math.abs(v)<5&&Math.abs(y-target)<.5){set(target);v=0;return}raf=requestAnimationFrame(step)};
 raf=requestAnimationFrame(step);
};
const to=(i,vel)=>{at=i;$('handle').setAttribute('aria-expanded',i>0);vel===undefined?spring(DET[i]):spring(DET[i],vel,Math.abs(vel)>200?.8:1,.3);lockBody()};
const rubber=(o,d,c=.55)=>(o*d*c)/(d+c*Math.abs(o));
const project=(vel,d=.998)=>(vel/1000)*d/(1-d);
let drag=null;
// Ziehen am Griff jederzeit; auf dem Inhalt, solange das Menü nicht ganz offen ist (wie Apple Karten)
const dstart=(e,src)=>{
 if(desk.matches||drag)return;
 if(src==='grab'&&e.target.closest('#search,#close'))return;
 if(src==='body'&&(cur==='ebenen'||at===2||e.target.closest('input[type=range],.seg')))return;
 cancelAnimationFrame(raf);v=0;drag={id:e.pointerId,el:e.currentTarget,src,s:e.clientY,y0:y,h:[[e.clientY,performance.now()]],m:false};
};
const dmove=e=>{
 if(!drag||e.pointerId!==drag.id)return;const dy=e.clientY-drag.s;
 if(!drag.m){if(Math.abs(dy)<8)return;drag.m=true;try{drag.el.setPointerCapture(e.pointerId)}catch(_){}}
 let n=drag.y0+dy;if(n<0)n=-rubber(-n,H);else if(n>DET[0])n=DET[0]+rubber(n-DET[0],H);set(n);
 drag.h.push([e.clientY,performance.now()]);if(drag.h.length>6)drag.h.shift();
};
const dup=e=>{
 if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;
 if(!d.m){if(d.src==='grab')to(at===0?1:at===1?2:cur==='ebenen'?0:1);return}
 // Tempo nur aus den letzten 100 ms: Wer vor dem Loslassen anhält, wirft nicht
 const now=performance.now(),hs=d.h.filter(x=>now-x[1]<100),a=hs[0],b=hs[hs.length-1],dt=hs.length>1?Math.max(.008,(b[1]-a[1])/1000):0,vel=dt?Math.max(-4000,Math.min(4000,(b[0]-a[0])/dt)):0,p=y+project(vel);
 let best=0;DET.forEach((x,i)=>{if(Math.abs(x-p)<Math.abs(DET[best]-p))best=i});to(best,vel);
};
['grab','body'].forEach(id=>$(id).addEventListener('pointerdown',e=>dstart(e,id)));
// Am Fenster lauschen, damit auch schnelles Ziehen mit der Maus nicht abreisst
addEventListener('pointermove',dmove);addEventListener('pointerup',dup);addEventListener('pointercancel',dup);
$('handle').addEventListener('click',e=>{if(e.detail===0&&!desk.matches)to(at===0?1:at===1?2:0)}); // Tastatur und VoiceOver; Tipps laufen über das Ziehen
// Ebenen scrollen bereits auf halber Höhe; andere Bereiche erst bei voller Höhe.
const lockBody=()=>{const body=$('body');body.classList.toggle('lock',!desk.matches&&(at===0||(cur!=='ebenen'&&at<2)));body.inert=!desk.matches&&at===0};
$('body').addEventListener('focusin',e=>{if(cur!=='ebenen'&&!desk.matches&&at===1&&e.target.matches(':focus-visible'))to(2)});

// ── Bereiche ──
let mk=null,ol=null; // gewählter Punkt und Parzellenumriss
const TITLES={suche:'',ebenen:'Ebenen',info:'Info'};
const show=t=>{
 cur=t;
 sheet.dataset.pane=t;
 $('b_layers').setAttribute('aria-expanded',String(t==='ebenen'));
 document.querySelectorAll('.pane').forEach(p=>p.hidden=p.id!=='p_'+t);
 $('hd_suche').hidden=t!=='suche';$('hd_t').hidden=t==='suche';$('stitle').textContent=TITLES[t];
 $('body').scrollTop=0;
 if(t==='ebenen')scan();else cancelScan();
};

// ── Kartenknöpfe ──
// Zurück zur Suche oder zur gewählten Parzelle
const closePane=()=>{show('suche');layout();if(!desk.matches)to(mk?1:0)};
const openPane=t=>{if(cur===t&&(at>0||desk.matches)){closePane();return}show(t);layout();if(!desk.matches)to(1)};
$('b_layers').addEventListener('click',()=>openPane('ebenen'));
$('b_info').addEventListener('click',()=>openPane('info'));
$('close').addEventListener('click',closePane);
addEventListener('keydown',e=>{if(e.key==='Escape'&&cur!=='suche')closePane()});
let tt=0;const toast=(m,ms=6000)=>{
 clearTimeout(tt);$('toast').classList.toggle('on',!!m);
 if(m){$('toast').textContent=m;tt=setTimeout(()=>toast(''),ms)}else tt=setTimeout(()=>{$('toast').textContent=''},300); // Text erst nach dem Ausblenden leeren
};
$('b_home').addEventListener('click',()=>map.flyTo(HOME,16,{duration:reduce?0:.6}));
$('b_zoom_in').addEventListener('click',()=>map.zoomIn());
$('b_zoom_out').addEventListener('click',()=>map.zoomOut());
$('map').addEventListener('keydown',e=>{if(e.target===$('map')&&e.key==='Enter'){e.preventDefault();q.blur();q.value='';qx.style.display='none';pick(map.getCenter())}});
let me=null;
$('b_locate').addEventListener('click',()=>{
 if(!navigator.geolocation){toast('Dieser Browser kennt den Standort nicht.');return}
 toast('Standort wird gesucht …',12000);
 navigator.geolocation.getCurrentPosition(p=>{
  toast('');const ll=[p.coords.latitude,p.coords.longitude];if(me)map.removeLayer(me);
  me=L.circleMarker(ll,{radius:8,color:'#fff',weight:3,fillColor:'#0a84ff',fillOpacity:1}).addTo(map);map.flyTo(ll,17,{duration:reduce?0:.6});
 },e=>toast(e.code===1?'Standort nicht freigegeben. Du kannst den Zugriff in den Einstellungen des Browsers erlauben.':'Standort nicht gefunden. Bitte nochmals versuchen.'),{enableHighAccuracy:true,timeout:10000});
});

// ── Suche (Adressen und Parzellen in Löhningen) ──
const q=$('q'),qx=$('qx'),res=$('results');let qt=0;const searchTask=Q.latest(),pointTask=Q.latest();
// Tastatur auf dem Handy: iOS schiebt sonst die ganze Seite hoch und das Suchfeld aus dem Bild.
// Darum das Menü zuerst nach oben setzen, dann fokussieren, und der sichtbaren Fläche folgen.
const vv=window.visualViewport,root=document.documentElement;
const kbfit=()=>{
 if(!root.classList.contains('kb'))return;
 if(scrollY)scrollTo(0,0);
 cancelAnimationFrame(raf);v=0;at=2;$('handle').setAttribute('aria-expanded','true');lockBody();set(vv?vv.offsetTop:0);
 $('body').style.paddingBottom=Math.max(0,innerHeight-(vv?vv.height:innerHeight))+24+'px';
};
const kbon=()=>{if(desk.matches)return;root.classList.add('kb');kbfit()};
let ty=null;
q.addEventListener('touchstart',e=>{ty=e.touches[0].clientY},{passive:true});
q.addEventListener('touchend',e=>{
 if(desk.matches||document.activeElement===q||ty===null||Math.abs(e.changedTouches[0].clientY-ty)>8)return;
 e.preventDefault();kbon();q.focus({preventScroll:true});
});
q.addEventListener('focus',kbon);
q.addEventListener('blur',()=>{if(!root.classList.contains('kb'))return;root.classList.remove('kb');$('body').style.paddingBottom='';scrollTo(0,0);if(at===2)set(DET[2])});
if(vv){vv.addEventListener('resize',kbfit);vv.addEventListener('scroll',kbfit)}
q.addEventListener('keydown',e=>{
 if(e.key!=='Enter')return;e.preventDefault();
 const hits=q.value.trim()?res.querySelectorAll('.row'):[];if(hits.length===1)hits[0].click();else q.blur(); // mehrere Treffer: Tastatur zu, Liste zeigen
});
q.addEventListener('input',()=>{
 qx.style.display=q.value?'grid':'none';clearTimeout(qt);searchTask.cancel();resetSelection();
 $('body').scrollTop=0;
 const s=q.value.trim();if(!s){recent();return}
 const token=searchTask.begin();
 res.innerHTML='<p class="hint">Suche läuft …</p>';
 qt=setTimeout(()=>find(s,token),220);
});
qx.addEventListener('click',e=>{e.preventDefault();clearSel();q.focus()});
// Letzte fünf Suchen, nur auf diesem Gerät gespeichert
const store={get(){try{const a=JSON.parse(localStorage.getItem('zp_recent')||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x.l==='string'&&Q.isLocalLabel(x.l)&&Number.isFinite(x.lat)&&Number.isFinite(x.lon)):[]}catch(e){return[]}},
 set(a){try{localStorage.setItem('zp_recent',JSON.stringify(a))}catch(e){}}};
const goto=(l,lat,lon)=>{
 store.set([{l,lat,lon},...store.get().filter(x=>x.l!==l)].slice(0,5));
 q.blur();q.value=l;qx.style.display='grid';const ll=L.latLng(lat,lon);map.flyTo(above(ll,18),18,{duration:reduce?0:.6});pick(ll);
};
const recent=()=>{
 const a=store.get();if(!a.length){res.innerHTML='';return}
 res.innerHTML='<h2>Letzte Suchen</h2><div class="list">'+a.map(x=>'<button class="row"><span class="t">'+esc(x.l)+'</span><span class="chev">›</span></button>').join('')+'</div><button class="retry" id="rclear" style="margin-left:4px">Verlauf löschen</button>';
 res.querySelectorAll('.row').forEach((b,i)=>b.addEventListener('click',()=>goto(a[i].l,a[i].lat,a[i].lon)));
 $('rclear').addEventListener('click',()=>{store.set([]);recent()});
};
const HINT=$('parcel').innerHTML;
const resetSelection=()=>{
 ++pn;pointTask.cancel();if(mk)map.removeLayer(mk);if(ol)map.removeLayer(ol);mk=ol=null;
 $('parcel').innerHTML=HINT;$('zone').hidden=true;$('whole').hidden=true;$('whole').replaceChildren();
};
const clearSel=()=>{
 clearTimeout(qt);searchTask.cancel();resetSelection();
 q.value='';qx.style.display='none';recent();$('body').scrollTop=0;
};
const SEARCH='https://api3.geo.admin.ch/rest/services/api/SearchServer?';
async function find(s,token){
 const spec=Q.searchSpec(s),p=new URLSearchParams({searchText:spec.text,type:'locations',origins:spec.origins,sr:'4326',limit:'12'});
 try{
  const list=await getList(SEARCH+p,'results',token.signal);
  if(!searchTask.isCurrent(token))return;
  const it=Q.searchMatches(list,spec);
  res.innerHTML=it.length?'<div class="list">'+it.map((a,i)=>'<button class="row" data-i="'+i+'"><span class="t">'+esc((a.label||'').replace(/<[^>]+>/g,''))+
   '<small>'+(a.origin==='parcel'?'Parzelle':'Adresse')+'</small></span><span class="chev">›</span></button>').join('')+'</div>'
   :'<p class="hint">Keine Treffer in Löhningen.</p>';
  res.querySelectorAll('.row').forEach(b=>b.addEventListener('click',()=>{
   if(!searchTask.isCurrent(token))return;const a=it[+b.dataset.i];goto((a.label||'').replace(/<[^>]+>/g,''),a.lat,a.lon);
  }));
 }catch(e){if(searchTask.isCurrent(token))res.innerHTML='<p class="hint">Suche zurzeit nicht verfügbar.</p>'}
}

// ── Parzelle und Zone an einem Punkt ──
const toLV95=(lat,lng)=>{const p=(lat*3600-169028.66)/10000,l=(lng*3600-26782.5)/10000;
 return [Math.round(2600072.37+211455.93*l-10938.51*l*p-.36*l*p*p-44.54*l*l*l),Math.round(1200147.07+308807.95*p+3745.25*l*l+76.63*p*p-194.56*l*l*p+119.79*p*p*p)]};
const I={
 doc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
 map:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
 copy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'
};
let pn=0;const box=$('parcel');
// Auf dem Handy verdeckt das halb offene Menü die untere Kartenhälfte: Punkt in die Mitte des freien Teils rücken
const covered=()=>desk.matches?0:innerHeight*.52;
const above=(ll,z)=>map.unproject(map.project(ll,z).add([0,(map.getSize().y-innerHeight+covered())/2-(desk.matches?0:50)]),z);
function pick(ll){
 const n=++pn,token=pointTask.begin(); // Nur die Antworten zum zuletzt gewählten Punkt anzeigen
 if(mk)map.removeLayer(mk);if(ol){map.removeLayer(ol);ol=null}
 searchTask.cancel();clearTimeout(qt);res.innerHTML='';$('whole').hidden=true;$('whole').replaceChildren();
 mk=L.circleMarker(ll,{radius:7,color:'#fff',weight:3,fillColor:'#d1242f',fillOpacity:1}).addTo(map);
 show('suche');if(!desk.matches&&at!==1)to(1);
 zone(ll,n,token.signal);parcel(ll,n,token.signal);
}
map.on('click',e=>{q.blur();q.value='';qx.style.display='none';pick(e.latlng);
 if(e.containerPoint.y>innerHeight-covered()-30)map.panTo(above(e.latlng,map.getZoom()));
});

// Zone und Festlegungen als lesbare Karte statt Rohtabelle
const STAT={inKraft:['In Kraft','ok'],laufendeAenderung:['Laufende Änderung','warn'],AenderungMitVorwirkung:['Änderung mit Vorwirkung','warn'],AenderungOhneVorwirkung:['Änderung ohne Vorwirkung','warn']};
const fdate=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');return m?m[3]+'.'+m[2]+'.'+m[1]:''};
const findUrl=o=>{if(typeof o==='string')return Q.safeUrl(o);if(o&&typeof o==='object'){for(const k in o){const u=findUrl(o[k]);if(u)return u}}return ''};
// Text aus «Titel», auch wenn er je Sprache verschachtelt ist
const textOf=v=>{if(typeof v==='string')return v;if(!v||typeof v!=='object')return '';
 const k=Object.keys(v).sort((x,y)=>/^(text|de|deutsch)$/i.test(y)-/^(text|de|deutsch)$/i.test(x));for(const i of k){const t=textOf(v[i]);if(t.length>2)return t}return ''};
const pickKey=(o,re)=>{for(const k in o)if(re.test(k)){const t=textOf(o[k]);if(t&&!/^https?:/.test(t))return t}return ''};
const docs=raw=>{let a=raw;
 if(typeof a==='string'){try{a=JSON.parse(a)}catch(e){return (raw.match(/https?:\/\/[^"\s<>\\]+/g)||[]).map(url=>Q.safeUrl(url)).filter(Boolean).map(url=>({url,title:'',typ:'',nr:'',ab:''}))}}
 if(a&&Array.isArray(a.Dokumente))a=a.Dokumente;if(!Array.isArray(a))a=a?[a]:[];
 return a.map(d=>({url:findUrl(d),title:pickKey(d,/^titel|^title/i)||pickKey(d,/abkuerzung/i),typ:pickKey(d,/^typ|^art/i),nr:pickKey(d,/offiziellenr/i),ab:pickKey(d,/publiziert.?ab/i)})).filter(d=>d.url)};
// Der Kartendienst liefert nur HTML («Feld: Wert» je Zeile, Titel je Ebene fett). Daraus Objekte lesen.
const parseInfo=html=>{
 const t=new DOMParser().parseFromString(html.replace(/\s*[\r\n]+\s*/g,' ').replace(/<(b|strong|th|dt|h\d)\b[^>]*>/gi,'\n\u0001').replace(/<br\b[^>]*>|<\/(p|div|tr|li|h\d|table|dd)>/gi,'\n'),'text/html').body.textContent;
 const out=[];let f=null,key='',layer='';
 const add=()=>{f={layer,p:Object.create(null)};out.push(f)};
 for(const line of t.split('\n')){
  const bold=line.includes('\u0001'),l=line.replace(/\u0001/g,'').replace(/\u00a0/g,' ').trim();if(!l)continue;
  const m=/^([A-Za-zÄÖÜäöü][\wÄÖÜäöü]*)\s*:(?!\/\/)\s*(.*)$/.exec(l);
  if(m){if(!f||m[1] in f.p)add();key=m[1];f.p[key]=m[2]}
  else if(bold||!f){layer=l;f=null;key=''}
  else f.p[key]+=' '+l;
 }
 // Grundnutzung oder Überlagerung: massgebend ist der Code der Hauptnutzung des Bundes (unter 50 = Grundnutzung), sonst der Titel
 out.forEach(f=>{const c=/^\d{2}/.exec(f.p.Code_Hauptnutzung||'');f.grund=c?+c[0]<50:/^grundnutzung/i.test(f.layer)});
 return {list:out,empty:!t.trim()||/no results|keine (treffer|ergebnisse|resultate)/i.test(t)};
};
async function zone(ll,n,signal){
 // GetFeatureInfo ist eine Abfrage des markierten Punkts, nicht der gesamten Parzelle.
 const wq=Q.pointQuery(map.options.crs.project(ll));
 let html='';
 const box=$('zcard');$('zone').hidden=false;box.innerHTML='<h2>Zonen am markierten Punkt</h2><p class="hint">Wird geladen …</p>';
 try{
  html=await get(NPL+'?'+wq,signal);
  if(n!==pn)return;
  if(/<(?:\w+:)?(?:ServiceException|ExceptionReport)\b/i.test(html)){const x=html;html='';throw new Error('Meldung des Kartendienstes: '+x.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,110))}
  const {list,empty}=parseInfo(html),fs=list.filter(f=>f.p.Bezeichnung_Typ_kommunal||f.p.Bezeichnung_Typ_kantonal);
  if(!fs.length&&!empty)throw new Error('unerwartete Antwort');
  const g=fs.filter(f=>f.grund),u=fs.filter(f=>!f.grund);
  if(!fs.length){box.innerHTML='<h2>Zonen am markierten Punkt</h2><p class="hint">Keine Festlegung an diesem Punkt gemeldet. Die gesamte Parzelle ist damit nicht beurteilt.</p>';return}
  const seen=new Set(),dl=[];
  fs.forEach(f=>docs(f.p.Dokument||f.p.Dokumente).forEach(d=>{if(!seen.has(d.url)){seen.add(d.url);dl.push(d)}}));
  dl.sort((a,b)=>(/rechtsvorschrift/i.test(b.typ)?1:0)-(/rechtsvorschrift/i.test(a.typ)?1:0));
  const card=(p,big)=>{
   const st=STAT[p.Rechtsstatus]||[p.Rechtsstatus||'',''];
   const name=p.Bezeichnung_Typ_kommunal||p.Bezeichnung_Typ_kantonal||'Unbenannt';
   const sub=[p.Bezeichnung_Typ_kommunal&&p.Bezeichnung_Typ_kantonal!==p.Bezeichnung_Typ_kommunal?p.Bezeichnung_Typ_kantonal:'',p.Bezeichnung_Hauptnutzung].filter(Boolean).join(' · ');
   const zt=[...ZALL,...ZU].find(z=>String(z[0])===String(p.Code_Hauptnutzung||'').slice(0,2));
   return '<div class="zcard">'+(zt?sq(zt):'')+
    '<div><div class="zname"'+(big?'':' style="font-size:1rem"')+'>'+esc(name)+'</div>'+(sub?'<div class="zsub">'+esc(sub)+'</div>':'')+
    '<div class="tags">'+(st[0]?'<span class="tag '+st[1]+'">'+esc(st[0])+'</span>':'')+(p.Publiziert_ab?'<span class="tag">seit '+esc(fdate(p.Publiziert_ab))+'</span>':'')+'</div>'+
    (p.Bemerkungen?'<div class="zsub" style="margin-top:6px">'+esc(p.Bemerkungen)+'</div>':'')+'</div></div>';
  };
  const over=[...new Set(u.map(f=>f.p.Bezeichnung_Typ_kommunal||f.p.Bezeichnung_Typ_kantonal))];
  box.innerHTML='<h2>Zonen am markierten Punkt · ohne Rechtsverbindlichkeit</h2><p class="hint">Diese Abfrage gilt nur am Marker. Weitere Festlegungen auf der Parzelle können abweichen.</p>'+(list.length>=50||list.length>fs.length?'<p class="hint">Die Antwort kann unvollständig sein. Bitte amtlichen ÖREB-Auszug prüfen.</p>':'')+(over.length?'<button id="zover">Überlagert von: '+esc(over.join(', '))+' ›</button><div style="height:8px"></div>':'')+
   (g.length?g.map(f=>card(f.p,true)).join('<div style="height:8px"></div>'):'<p class="hint">Keine Grundnutzung erfasst.</p>')+
   (u.length?'<h2 id="zu">Überlagernde Festlegungen</h2>'+u.map(f=>card(f.p,false)).join('<div style="height:8px"></div>'):'')+
   (dl.length?'<h2>Rechtsgrundlagen und Pläne</h2><div class="list">'+dl.map(d=>'<a class="row" target="_blank" rel="noopener" href="'+esc(d.url)+'"><span class="ic doc">'+I.doc+'</span><span class="t">'+
    esc(d.title||d.url.split('/').pop())+'<small>'+esc([d.typ,d.nr,fdate(d.ab)].filter(Boolean).join(' · '))+'</small></span><span class="chev">›</span></a>').join('')+'</div>':'')+
   '<p class="src">Massgebend sind der genehmigte Zonenplan der Gemeinde und der amtliche ÖREB-Auszug.</p><button class="retry" id="zleg" style="margin-left:4px">Zonenfarben erklären</button>';
  const jump=el=>{if(!desk.matches)to(2);if(el)$('body').scrollTop+=el.getBoundingClientRect().top-$('body').getBoundingClientRect().top-4};
  if($('zover'))$('zover').onclick=()=>jump($('zu'));
  $('zleg').onclick=()=>{show('ebenen');layout();if(!$('c_grund').checked)$('c_grund').click();jump($('c_grund').closest('.row'))};
 }catch(e){
  if(n!==pn)return;
  box.innerHTML='<h2>Zonen am markierten Punkt</h2><p class="hint">Zone nicht geladen. Das heisst nicht, dass hier keine Zone gilt.<br><button class="retry">Nochmals versuchen</button></p><div></div><p class="src">Grund: '+esc(e.message)+'</p>';
  box.querySelector('button').onclick=()=>zone(ll,n,signal);
  // Ersatz: Tabelle des Kantons unverändert zeigen. Blockiert der Browser die Abfrage, geht das nur direkt im Rahmen.
  const f=document.createElement('iframe');f.title='Tabelle des Kantons';
  f.setAttribute('sandbox','');if(e.blocked)f.src=NPL+'?'+wq;else if(html){f.srcdoc=html}else return;
  box.querySelector('div').replaceChildren(f);
 }
}
async function parcel(ll,n,signal){
 const [E,N]=toLV95(ll.lat,ll.lng);
 const gaMap='https://map.geo.admin.ch/?lang=de&center='+E+','+N+'&z=12&layers=ch.kantone.cadastralwebmap-farbe';
 box.innerHTML='<div class="ptop"><div class="pnum">Parzelle …</div><span class="x skel"></span></div><div class="pmeta">Wird gesucht …</div><div class="acts" aria-hidden="true">'+['ÖREB-Auszug','Geoportal SH','E-GRID kopieren'].map(t=>'<div class="skel-box"><div class="act skel">'+I.doc+'<span>'+t+'</span></div></div>').join('')+'</div>';
 const x=ll.lng,y=ll.lat,p=new URLSearchParams({geometryType:'esriGeometryPoint',geometry:x+','+y,sr:'4326',layers:'all:ch.kantone.cadastralwebmap-farbe',tolerance:'0',mapExtent:[x-.0005,y-.0005,x+.0005,y+.0005].join(','),imageDisplay:'100,100,96',returnGeometry:'true',geometryFormat:'geojson',lang:'de'});
 const none=m=>{box.innerHTML='<p class="hint">'+m+'</p><div class="acts"><a class="act" target="_blank" rel="noopener noreferrer" href="'+gaMap+'">'+I.map+'Bundeskarte</a></div>'};
 try{
  const list=await getList('https://api3.geo.admin.ch/rest/services/api/MapServer/identify?'+p,'results',signal);
  if(n!==pn)return;
  const at=x=>x?.attributes||x?.properties||{},hit=list.find(x=>Q.validEgrid(Q.egrid(at(x).egris_egrid)))||list.find(x=>at(x).number!=null),a=hit&&at(hit);
  if(!a){none(list.length?'Parzellenantwort unvollständig.':'Keine Parzelle an dieser Stelle gefunden.');return}
  const eg=Q.egrid(a.egris_egrid),valid=Q.validEgrid(eg);
  if(hit.geometry&&/Polygon$/.test(hit.geometry.type))ol=L.geoJSON(hit.geometry,{interactive:false,style:{color:'#d1242f',weight:3,fillColor:'#d1242f',fillOpacity:.12}}).addTo(map);
  if(mk)mk.bringToFront();
  const shPortal=Q.safeUrl(a.geoportal_url,'map.geo.sh.ch');
  box.innerHTML='<div class="ptop"><div class="pnum">Parzelle '+esc(a.number??'unbekannt')+'</div><button class="x" id="pclear" aria-label="Auswahl aufheben"></button></div><div class="pmeta"><span id="gem"></span>'+(valid?'E-GRID '+esc(eg):'E-GRID nicht verfügbar')+'</div>'+
   '<div class="acts"><a class="act pri" id="oereblink" hidden target="_blank" rel="noopener noreferrer">'+I.doc+'ÖREB-Auszug</a>'+
   '<a class="act" id="portal" target="_blank" rel="noopener noreferrer" href="'+esc(shPortal||gaMap)+'">'+I.map+(shPortal?'Geoportal SH':'Bundeskarte')+'</a>'+
   (valid?'<button class="act" id="cpy">'+I.copy+'<span>E-GRID kopieren</span></button>':'')+'</div>';
  $('pclear').onclick=()=>{clearSel();if(!desk.matches)to(0)};
  const c=$('cpy');if(c)c.onclick=()=>navigator.clipboard?.writeText? navigator.clipboard.writeText(eg).then(()=>{c.lastChild.textContent='Kopiert';setTimeout(()=>{c.lastChild.textContent='E-GRID kopieren'},2000)}).catch(()=>{c.lastChild.textContent=eg}):c.lastChild.textContent=eg;
  if(!valid)return;
  const context=await commune(eg,n,signal);
  if(n!==pn)return;
  const sh=context?.sh===true||(!context&&!!shPortal);
  if(sh){
   const link=$('oereblink');link.href='https://oereb.geo.sh.ch/extract/pdf/?EGRID='+encodeURIComponent(eg);link.hidden=false;
   const portal=$('portal');portal.href='https://map.geo.sh.ch/oereb?egrid='+encodeURIComponent(eg);portal.innerHTML=I.map+'Geoportal SH';
   wholeParcel(eg,n,signal);
  }else{
   const whole=$('whole');whole.hidden=false;whole.innerHTML='<h2>Gesamte Parzelle · ÖREB</h2><p class="hint">Der Schaffhauser ÖREB-Webservice konnte für diesen E-GRID nicht zugeordnet werden. Bitte zuständigen amtlichen Kataster öffnen.</p>';
  }
 }catch(e){if(n===pn)none('Parzellenabfrage nicht möglich.')}
}
// Gemeindename und Kanton aus dem amtlichen Suchdienst; keine fremden Parzellen als lokale Treffer ausgeben.
async function commune(eg,n,signal){
 try{
  const list=await getList(SEARCH+new URLSearchParams({searchText:eg,type:'locations',origins:'parcel',sr:'4326',limit:'5'}),'results',signal);
  const a=list.map(x=>x?.attrs).find(a=>a?.origin==='parcel'&&Q.egrid(a.label?.replace(/<[^>]*>/g,'')).includes(eg));
  const label=a?.label||'',m=/<b>(.+?)<\/b>/i.exec(label),plain=label.replace(/<[^>]*>/g,' ');
  if(n===pn&&m&&$('gem'))$('gem').textContent=m[1]+' · ';
  return a?{sh:/\bSH\b/.test(plain)}:null;
 }catch(e){return null}
}
// Die flächenbezogene Auswertung stammt vom amtlichen ÖREB-Webservice, nicht aus Stichproben der WMS-Karte.
async function wholeParcel(eg,n,signal){
 const whole=$('whole'),url=Q.extractUrl(eg);
 whole.hidden=false;
 whole.innerHTML='<h2>Gesamte Parzelle · ÖREB</h2><p class="hint" role="status">Amtlicher Auszug wird abgefragt …</p>';
 try{
  const xml=await get(url,signal);
  if(n!==pn)return;
  const summary=Q.parcelSummary(new DOMParser().parseFromString(xml,'application/xml'),eg);
  const fmt=v=>Number(v).toLocaleString('de-CH',{maximumFractionDigits:2});
  const rows=summary.restrictions.map(r=>{
   const shares=[r.area!==''?fmt(r.area)+' m²':'',r.percent!==''?fmt(r.percent)+' %':'',r.length!==''?fmt(r.length)+' m':'',r.points!==''?fmt(r.points)+' Punkte':''].filter(Boolean);
   return '<div class="zcard"><div><div class="zname">'+esc(r.name)+'</div><div class="zsub">'+esc(r.theme)+'</div><div class="tags">'+[r.status,...shares].filter(Boolean).map(s=>'<span class="tag">'+esc(s)+'</span>').join('')+'</div></div></div>';
  }).join('');
  whole.innerHTML='<details><summary>Gesamte Parzelle · ÖREB ('+summary.restrictions.length+' Einträge)</summary>'+
   '<p class="hint">Aus dem amtlichen XML-Auszug. Anteile sind die gelieferten Werte, keine Schätzung aus der Karte.</p>'+
   (rows||'<p class="hint">Der Webservice meldet keine Einschränkungseinträge. Das ist kein Nachweis, dass keine Einschränkungen gelten.</p>')+
   (summary.noData.length?'<p class="hint">Themen ohne Daten: '+esc(summary.noData.join(', '))+'</p>':'')+
   '<p class="src">Für sämtliche rechtsverbindlichen Angaben den amtlichen ÖREB-Auszug öffnen.</p></details>';
 }catch(e){
  if(n!==pn)return;
  whole.innerHTML='<h2>Gesamte Parzelle · ÖREB</h2><p class="hint">Gesamtauswertung momentan nicht abrufbar. Die darunter stehenden Punktdaten gelten nicht für die ganze Parzelle.</p><button class="retry" id="wholeRetry">Nochmals versuchen</button>';
  $('wholeRetry').onclick=()=>wholeParcel(eg,n,signal);
 }
}

// ── Start ──
const relayout=()=>{layout();if(desk.matches){sheet.style.transform='';return}if(root.classList.contains('kb'))kbfit();else set(DET[at])};
addEventListener('resize',relayout);
const fit=()=>{map.invalidateSize({pan:false});relayout()};
if(window.visualViewport)visualViewport.addEventListener('resize',fit);
addEventListener('orientationchange',()=>setTimeout(fit,300));
addEventListener('pageshow',()=>setTimeout(fit,50));
desk.addEventListener('change',()=>{map.attributionControl.setPosition(desk.matches?'bottomright':'topleft');if(desk.matches){root.classList.remove('kb');$('body').style.paddingBottom=''}else at=cur!=='suche'||mk||q.value?1:0;fit();lockBody()});
show('suche');recent();layout();set(DET[0]);lockBody();
}
