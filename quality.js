/* Dependency-free validation and request coordination for Zonenplan. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.ZPQuality=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const text=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
 const normalized=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bloehningen\b/g,'lohningen');
 const local=s=>/\blohningen\b/.test(normalized(s));
 const egrid=s=>String(s??'').replace(/\s+/g,'').toUpperCase();
 const validEgrid=s=>/^CH\d{12}$/.test(s);
 const coordinate=x=>x!==null&&x!==''&&x!==undefined&&Number.isFinite(Number(x));
 function searchSpec(raw){
  const s=text(raw).slice(0,160),eg=egrid(s);
  const parcel=/^(\d+[a-z]?)\s*(?:l[öo]hningen|loehningen)?$/i.exec(s);
  if(validEgrid(eg))return {text:eg,origins:'parcel',egrid:eg,number:''};
  if(parcel)return {text:parcel[1]+' Löhningen',origins:'parcel',egrid:'',number:parcel[1].toLowerCase()};
  return {text:local(s)?s:s+' Löhningen',origins:'address,parcel',egrid:'',number:''};
 }
 function parcelNumber(label){
  const before=text(label).split('(')[0].trim(),m=/\b(\d+[a-z]?)$/i.exec(before);
  return m?m[1].toLowerCase():'';
 }
 function searchMatches(results,spec){
  return (Array.isArray(results)?results:[]).map(r=>r?.attrs).filter(a=>{
   if(!a||!local(a.label)||!['address','parcel'].includes(a.origin)||!coordinate(a.lat)||!coordinate(a.lon)||Math.abs(Number(a.lat))>90||Math.abs(Number(a.lon))>180)return false;
   if(spec.origins==='parcel'&&a.origin!=='parcel')return false;
   if(spec.number&&parcelNumber(a.label)!==spec.number)return false;
   if(spec.egrid&&!(egrid(text(a.label)).match(/CH\d{12}(?!\d)/g)||[]).includes(spec.egrid))return false;
   return true;
  }).map(a=>({...a,lat:Number(a.lat),lon:Number(a.lon)}));
 }
 function latest(){
  let active=null;
  const cancel=()=>{if(active)active.abort();active=null};
  return {begin(){cancel();active=new AbortController();return active},cancel,isCurrent(token){return !!token&&active===token&&!token.signal.aborted}};
 }
 const POINT_LAYERS=['grundnutzung','ueberlagernde_nutzungsplaninhalte_flaechenbezogene_festlegungen','ueberlagernde_nutzungsplaninhalte_linienbezogene_festlegungen','ueberlagernde_nutzungsplaninhalte_punktbezogene_festlegungen'];
 function pointQuery(c){
  const h=101*.6/2,lay=POINT_LAYERS.join(',');
  return new URLSearchParams({SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetFeatureInfo',LAYERS:lay,QUERY_LAYERS:lay,CRS:'EPSG:3857',BBOX:[c.x-h,c.y-h,c.x+h,c.y+h].join(','),WIDTH:101,HEIGHT:101,I:50,J:50,INFO_FORMAT:'text/html',FEATURE_COUNT:50});
 }
 function safeUrl(value,host){
  if(typeof value!=='string')return '';
  try{const url=new URL(value.trim());return url.protocol==='https:'&&!url.username&&!url.password&&(!host||(url.hostname===host&&!url.port))?url.href:''}catch(_){return ''}
 }
 function extractUrl(eg){
  return validEgrid(eg)?'https://oereb.geo.sh.ch/extract/xml/?'+new URLSearchParams({EGRID:eg,GEOMETRY:'false',LANG:'de',WITHIMAGES:'false'}):'';
 }
 const children=(el,n)=>Array.from(el?.children||[]).filter(c=>c.localName===n);
 const child=(el,n)=>children(el,n)[0];
 const desc=(el,n)=>Array.from(el?.getElementsByTagNameNS('*',n)||[]);
 const raw=(el,n)=>child(el,n)?.textContent?.trim()||'';
 // Multilingual values in the federal extract schema can be LocalisedText or LocalisedMText.
 function localized(el){
  if(!el)return '';
  const values=[...desc(el,'LocalisedText'),...desc(el,'LocalisedMText')];
  const preferred=values.find(v=>/^de(?:-CH)?$/i.test(raw(v,'Language')))||values[0];
  if(preferred)return raw(preferred,'Text')||preferred.textContent.trim();
  return child(el,'Text')?localized(child(el,'Text')):el.textContent.trim();
 }
 function number(el,n){
  const v=raw(el,n);
  return v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?v:'';
 }
 function parcelSummary(doc,eg){
  if(!validEgrid(eg)||desc(doc,'parsererror').length)throw new Error('Ungültige XML-Antwort');
  const re=desc(doc,'RealEstate').find(r=>egrid(raw(r,'EGRID'))===eg);
  if(!re)throw new Error('XML-Auszug enthält nicht den ausgewählten E-GRID');
  const restrictions=desc(re,'RestrictionOnLandownership').map(r=>{
   const theme=child(r,'Theme');
   const status=child(r,'Lawstatus');
   return {theme:localized(child(theme,'Text'))||raw(theme,'Code')||'Weitere Festlegung',name:localized(child(r,'LegendText'))||raw(r,'TypeCode')||'Nicht bezeichnet',
    status:localized(child(status,'Text'))||raw(status,'Code')||localized(status),
    area:number(r,'AreaShare'),percent:number(r,'PartInPercent'),length:number(r,'LengthShare'),points:number(r,'NrOfPoints')};
  });
  const noData=desc(doc,'ThemeWithoutData').map(r=>localized(child(r,'Text'))||raw(r,'Code')||localized(r)).filter(Boolean);
  return {restrictions,noData};
 }
 function layerHealth(notify){
  const failed=new Set(),bad=new Set();
  return {loading(id){bad.delete(id)},error(id){bad.add(id);failed.add(id);notify(failed)},loaded(id){if(!bad.has(id)&&failed.delete(id))notify(failed)},remove(id){bad.delete(id);if(failed.delete(id))notify(failed)}};
 }
 return {searchSpec,searchMatches,latest,pointQuery,safeUrl,extractUrl,parcelSummary,layerHealth,validEgrid,egrid,isLocalLabel:local};
});
