const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const qPath=path.join(__dirname,'../quality.js');
const Q=fs.existsSync(qPath)?require(qPath):{};
const fixture=(label,origin='parcel',lat=47.701,lon=8.554)=>({attrs:{label,origin,lat,lon}});
test('app scripts compile',()=>{for(const name of ['app.js','quality.js','theme.js']){const file=path.join(__dirname,'..',name);if(fs.existsSync(file))assert.doesNotThrow(()=>new Function(fs.readFileSync(file,'utf8')));}for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())assert.doesNotThrow(()=>new Function(m[1]));});
test('a specific parcel number never becomes a fuzzy address or another parcel',()=>{
 assert.equal(typeof Q.searchSpec,'function','strict parcel search must exist');
 const spec=Q.searchSpec('111');
 assert.equal(spec.origins,'parcel');
 assert.deepEqual(Q.searchMatches([
  fixture('<b>Löhningen SH</b> 111 (CH 1754 7767 0846)'),
  fixture('Löhningen SH 1111 (CH 1754 7767 0847)'),
  fixture('Herrengasse # 8224 Löhningen','address'),
  fixture('Beringen SH 111 (CH 1754 7767 0848)')],spec).map(a=>a.label),['<b>Löhningen SH</b> 111 (CH 1754 7767 0846)']);
 assert.deepEqual(Q.searchMatches([fixture('Herrengasse # 8224 Löhningen','address')],Q.searchSpec('999999999999999')),[]);
});
test('an address search excludes foreign parcels and malformed coordinates',()=>{
 assert.equal(typeof Q.searchMatches,'function');
 const out=Q.searchMatches([fixture('Schulgasse 1 8224 Löhningen','address'),fixture('Beringen SH 111'),fixture('Schulgasse 1 8224 Löhningen','address',NaN),{}],Q.searchSpec('Schulgasse 1'));
 assert.equal(out.length,1);assert.equal(out[0].origin,'address');
});
test('E-GRID search is exact, including formatted E-GRID',()=>{
 assert.equal(typeof Q.searchSpec,'function');
 const spec=Q.searchSpec('CH 1754 7767 0846');
 assert.equal(spec.origins,'parcel');
 assert.equal(Q.searchMatches([fixture('Löhningen SH 111 (CH 1754 7767 0846)'),fixture('Löhningen SH 1111 (CH 1754 7767 0847)')],spec).length,1);
});
test('new input invalidates and aborts an outstanding query immediately',()=>{
 assert.equal(typeof Q.latest,'function');
 const request=Q.latest(),old=request.begin();assert.equal(request.isCurrent(old),true);
 request.cancel();assert.equal(old.signal.aborted,true);assert.equal(request.isCurrent(old),false);
 const current=request.begin();assert.equal(request.isCurrent(current),true);assert.equal(current.signal.aborted,false);
});
test('point inquiry requests area, line and point overlays and base utilisation',()=>{
 assert.equal(typeof Q.pointQuery,'function');
 const p=Q.pointQuery({x:955000,y:6050000});
 const wanted=['grundnutzung','ueberlagernde_nutzungsplaninhalte_flaechenbezogene_festlegungen','ueberlagernde_nutzungsplaninhalte_linienbezogene_festlegungen','ueberlagernde_nutzungsplaninhalte_punktbezogene_festlegungen'];
 assert.deepEqual(p.get('QUERY_LAYERS').split(','),wanted);assert.equal(p.get('LAYERS'),p.get('QUERY_LAYERS'));assert.equal(p.get('I'),'50');assert.equal(p.get('J'),'50');
 assert.ok(Number(p.get('FEATURE_COUNT'))>=40);
});
test('external links only permit HTTPS, and optional host is exact',()=>{
 assert.equal(typeof Q.safeUrl,'function');
 for(const value of ['javascript:alert(1)','data:text/html,hi','http://example.com','https://user:pass@map.geo.sh.ch','//map.geo.sh.ch','https://map.geo.sh.ch.evil.example/'])assert.equal(Q.safeUrl(value,'map.geo.sh.ch'),'');
 assert.equal(Q.safeUrl('https://map.geo.sh.ch/oereb?egrid=CH175477670846','map.geo.sh.ch'),'https://map.geo.sh.ch/oereb?egrid=CH175477670846');
});
test('whole parcel extract URL identifies exactly the requested E-GRID',()=>{
 assert.equal(typeof Q.extractUrl,'function');
 const u=new URL(Q.extractUrl('CH175477670846'));
 assert.equal(u.hostname,'oereb.geo.sh.ch');assert.equal(u.pathname,'/extract/xml/');assert.equal(u.searchParams.get('EGRID'),'CH175477670846');
 assert.equal(Q.extractUrl('javascript:bad'),'');
});
test('whole parcel restriction summary uses the matching E-GRID, all themes and shares',()=>{
 assert.equal(typeof Q.parcelSummary,'function');
 // DOM-like fixture mirrors the namespaced extract structure; actual XML parsing is exercised in browser CI.
 const elem=(name,children=[],value='')=>({localName:name,children,textContent:value||children.map(x=>x.textContent).join(''),getElementsByTagNameNS(_,tag){return children.flatMap(c=>[...(c.localName===tag?[c]:[]),...c.getElementsByTagNameNS('*',tag)])}});
 const t=(n,v)=>elem(n,[],v),multi=(n,v)=>elem(n,[elem('LocalisedText',[t('Language','de'),t('Text',v)])]);
 const restriction=(theme,name,share)=>elem('RestrictionOnLandownership',[elem('Theme',[t('Code','ch.Nutzungsplanung'),multi('Text',theme)]),multi('LegendText',name),t('Lawstatus','inForce'),t('PartInPercent',share)]);
 const real=elem('RealEstate',[t('EGRID','CH175477670846'),restriction('Nutzungsplanung','Dorfkernzone','60'),restriction('Nutzungsplanung','Wohnzone','40'),elem('RestrictionOnLandownership',[elem('Theme',[multi('Text','Baulinien')]),multi('LegendText','Baulinie'),t('LengthShare','10')])]);
 const doc=elem('GetExtractByIdResponse',[elem('Extract',[real])]);
 const result=Q.parcelSummary(doc,'CH175477670846');assert.equal(result.restrictions.length,3);
 assert.deepEqual(result.restrictions.map(x=>[x.name,x.percent,x.length]),[['Dorfkernzone','60',''],['Wohnzone','40',''],['Baulinie','','10']]);
 assert.throws(()=>Q.parcelSummary(doc,'CH999999999999'),/E-GRID/i);
});
test('layer error remains visible until successful load or removal',()=>{
 assert.equal(typeof Q.layerHealth,'function');
 const states=[],tracker=Q.layerHealth(x=>states.push([...x]));
 tracker.loading('base');tracker.error('base');tracker.loaded('base');assert.deepEqual(states.at(-1),['base']);
 tracker.loading('base');tracker.loaded('base');assert.deepEqual(states.at(-1),[]);
 tracker.error('grund');tracker.remove('grund');assert.deepEqual(states.at(-1),[]);
});

test('GIS app icon assets and manifest are present at the declared sizes',()=>{
 const root=path.join(__dirname,'..');
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
 assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.display,'standalone');
 assert.match(html,/<link rel="manifest" href="manifest\.webmanifest">/);
 assert.match(html,/<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon\.png">/);
 assert.match(html,/<link rel="icon" type="image\/png" sizes="32x32" href="favicon\.png">/);
 assert.deepEqual(manifest.icons.map(icon=>icon.sizes),['192x192','512x512']);
 for(const [file,size] of [['favicon.png',32],['apple-touch-icon.png',180],...manifest.icons.map(icon=>[icon.src,parseInt(icon.sizes,10)])]){
  const png=fs.readFileSync(path.join(root,file));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
});
