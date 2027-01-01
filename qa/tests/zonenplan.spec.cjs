const {test,expect}=require('@playwright/test'),fs=require('node:fs'),path=require('node:path');
const leaf=path.dirname(require.resolve('leaflet/package.json'));
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xl2sAAAAASUVORK5CYII=','base64');
const EG='CH175477670846';
const result=(label,origin='parcel')=>({attrs:{label,origin,lat:47.7013,lon:8.5537}});
const valid=result('<b>Löhningen SH</b> 111 (CH 1754 7767 0846)');
const xml='<?xml version="1.0"?><GetExtractByIdResponse xmlns="http://schemas.geo.admin.ch/V_D/OeREB/1.0/Extract"><Extract><RealEstate><EGRID>'+EG+'</EGRID>'+
 '<RestrictionOnLandownership><Theme><Text><LocalisedText><Language>de</Language><Text>Nutzungsplanung</Text></LocalisedText></Text></Theme><LegendText><LocalisedText><Language>de</Language><Text>Dorfkernzone</Text></LocalisedText></LegendText><Lawstatus>inForce</Lawstatus><AreaShare>180</AreaShare><PartInPercent>60</PartInPercent></RestrictionOnLandownership>'+
 '<RestrictionOnLandownership><Theme><Text><LocalisedText><Language>de</Language><Text>Nutzungsplanung</Text></LocalisedText></Text></Theme><LegendText><LocalisedText><Language>de</Language><Text>Wohnzone</Text></LocalisedText></LegendText><AreaShare>120</AreaShare><PartInPercent>40</PartInPercent></RestrictionOnLandownership></RealEstate></Extract></GetExtractByIdResponse>';
const wms='<b>Grundnutzung</b><br>Bezeichnung_Typ_kommunal: Dorfkernzone<br>Code_Hauptnutzung: 14<br>Rechtsstatus: inKraft<br><b>Überlagerung Linien</b><br>Bezeichnung_Typ_kommunal: Baulinie<br>Code_Hauptnutzung: 81<br><b>Überlagerung Punkte</b><br>Bezeichnung_Typ_kommunal: Schutzpunkt<br>Code_Hauptnutzung: 91';
async function mocked(page,options={}){
 const state={baseFailure:!!options.baseFailure,pointQueries:[],searchQueries:[]};
 await page.route('https://**/*',async route=>{
  const u=new URL(route.request().url()),cors={'access-control-allow-origin':'*'};
  const ok=async(contentType,body,status=200)=>{try{await route.fulfill({status,contentType,body,headers:cors})}catch(e){if(!/closed|aborted|handled/i.test(String(e)))throw e}};
  if(u.hostname==='cdn.jsdelivr.net'){
   const file=u.pathname.split('/').pop();
   if(file==='leaflet.js'||file==='leaflet.css')return ok(file.endsWith('js')?'application/javascript':'text/css',fs.readFileSync(path.join(leaf,'dist',file)));
   return ok('image/png',pixel);
  }
  if(u.hostname==='wmts.geo.admin.ch'&&state.baseFailure){await route.abort();return}
  if(u.hostname==='api3.geo.admin.ch'&&u.pathname.endsWith('SearchServer')){
   const query=u.searchParams.get('searchText')||'';state.searchQueries.push(u);
   if(query.includes(EG))return ok('application/json',JSON.stringify({results:[valid]}));
   if(query.startsWith('111')){if(options.delaySearch)await new Promise(r=>setTimeout(r,700));return ok('application/json',JSON.stringify({results:[valid,result('Beringen SH 111 (CH 1754 7767 0847)')]}))}
   if(query.startsWith('222'))return ok('application/json',JSON.stringify({results:[result('Löhningen SH 222 (CH 1754 7767 0848)')]}));
   if(query.startsWith('Schulgasse'))return ok('application/json',JSON.stringify({results:[result('Schulgasse 1 8224 Löhningen','address')]}));
   return ok('application/json',JSON.stringify({results:[result('Herrengasse # 8224 Löhningen','address'),result('Beringen SH 999')]}));
  }
  if(u.hostname==='api3.geo.admin.ch'&&u.pathname.endsWith('/identify')){
   return ok('application/json',JSON.stringify({results:[{attributes:{number:'111',egris_egrid:EG,geoportal_url:'https://map.geo.sh.ch/'},geometry:{type:'Polygon',coordinates:[[[8.553,47.701],[8.554,47.701],[8.554,47.702],[8.553,47.702],[8.553,47.701]]]}}]}));
  }
  if(u.hostname==='oereb.geo.sh.ch'&&u.pathname==='/extract/xml/'){
   expect(u.searchParams.get('EGRID')).toBe(EG);
   return options.xmlFailure?ok('text/plain','Service unavailable',503):ok('application/xml',xml);
  }
  if(u.hostname==='geodienste.ch'&&u.searchParams.get('REQUEST')==='GetFeatureInfo'){
   state.pointQueries.push(u);return ok('text/html',wms);
  }
  return ok('image/png',pixel);
 });
 await page.goto('/');
 await expect(page.getByRole('searchbox')).toBeVisible();
 return state;
}
async function choose(page){
 await page.getByRole('searchbox').fill('111');
 await page.getByRole('button',{name:/Löhningen SH 111.*Parzelle/}).click();
 await expect(page.getByText('Parzelle 111',{exact:true})).toBeVisible();
}
test('exact search excludes foreign and fuzzy matches, clears old details, handles invalid query',async({page})=>{
 const state=await mocked(page);
 await choose(page);
 expect(state.searchQueries.some(u=>u.searchParams.get('origins')==='parcel')).toBeTruthy();
 await page.getByRole('searchbox').fill('999999999999999');
 await expect(page.getByText('Keine Treffer in Löhningen.')).toBeVisible();
 await expect(page.getByText('Parzelle 111',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:/Herrengasse|Beringen/})).toHaveCount(0);
});
test('superseded network response cannot replace a newer search',async({page})=>{
 const state=await mocked(page,{delaySearch:true});
 await page.getByRole('searchbox').fill('111');
 await expect.poll(()=>state.searchQueries.some(u=>u.searchParams.get('searchText').startsWith('111'))).toBeTruthy();
 await page.getByRole('searchbox').fill('222');
 await expect(page.getByRole('button',{name:/Löhningen SH 222.*Parzelle/})).toBeVisible();
 await expect(page.getByRole('button',{name:/Löhningen SH 111.*Parzelle/})).toHaveCount(0);
});
test('point shows all overlay types and official whole-parcel extract separately',async({page})=>{
 const state=await mocked(page);await choose(page);
 await expect(page.getByRole('heading',{name:/Zonen am markierten Punkt/})).toBeVisible();
 await expect(page.getByText('Baulinie',{exact:true})).toBeVisible();
 await expect(page.getByText('Schutzpunkt',{exact:true})).toBeVisible();
 expect(state.pointQueries[0].searchParams.get('QUERY_LAYERS').split(',')).toHaveLength(4);
 const summary=page.getByText('Gesamte Parzelle · ÖREB (2 Einträge)',{exact:true});
 await summary.click();
 await expect(page.getByText('Wohnzone',{exact:true})).toBeVisible();
 await expect(page.getByText('40 %',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'ÖREB-Auszug'})).toHaveAttribute('href',/CH175477670846/);
});
test('failed extract states that whole parcel was not evaluated and retains PDF',async({page})=>{
 await mocked(page,{xmlFailure:true});await choose(page);
 await expect(page.getByText(/Gesamtauswertung momentan nicht abrufbar/)).toBeVisible();
 await expect(page.getByRole('link',{name:'ÖREB-Auszug'})).toBeVisible();
});
test('base tile failure is visible and clears after retry',async({page})=>{
 const state=await mocked(page,{baseFailure:true});
 await expect(page.getByText(/Karte unvollständig.*Karte grau/)).toBeVisible();
 state.baseFailure=false;
 await page.locator('#nretry').click();
 await expect(page.locator('#notice')).toBeHidden();
});
test('keyboard and zoom buttons are reachable; Enter queries map centre',async({page})=>{
 const state=await mocked(page);
 await expect(page.getByRole('button',{name:'Karte vergrössern'})).toBeVisible();
 await page.getByRole('button',{name:'Karte vergrössern'}).click();
 await page.locator('#map').focus();await page.keyboard.press('Enter');
 await expect(page.getByText('Parzelle 111',{exact:true})).toBeVisible();
 expect(state.pointQueries.length).toBeGreaterThan(0);
});
test.describe('mobile',()=>{
 test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 test('selection, responsive sheet, layer switches and orientation preserve data',async({page})=>{
  await mocked(page);await choose(page);
  await expect(page.getByRole('button',{name:'Menü vergrössern oder verkleinern'})).toHaveAttribute('aria-expanded','true');
  await page.getByRole('button',{name:'Ebenen und Legende'}).click();
  // Expand via keyboard-equivalent handle: the content is scrollable when fully open.
  const handle=page.getByRole('button',{name:'Menü vergrössern oder verkleinern'});
  await handle.focus();await handle.press('Enter');
  await page.getByRole('checkbox',{name:'Überlagerungen (Linien)'}).check();
  await page.setViewportSize({width:1024,height:768});
  await expect(page.getByRole('checkbox',{name:'Überlagerungen (Linien)'})).toBeChecked();
  await page.getByRole('button',{name:'Schliessen'}).click();
  await expect(page.getByText('Parzelle 111',{exact:true})).toBeVisible();
 });
});

test.describe('Ebenenmenü',()=>{
 test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 for(const colorScheme of ['light','dark']){
  test('halbe Menühöhe: scrollen, Hintergrund und Transparenz ('+colorScheme+')',async({page})=>{
   await page.emulateMedia({colorScheme});
   await mocked(page);
   const layers=page.getByRole('button',{name:'Ebenen und Legende'});
   await layers.click();
   await expect(layers).toHaveAttribute('aria-expanded','true');
   await expect(page.locator('#sheet')).toHaveAttribute('data-pane','ebenen');
   await expect(page.locator('html')).toHaveAttribute('data-theme',colorScheme);
   await expect(page.getByText('Zonentypen im Kartenausschnitt nicht ermittelt.')).toBeVisible();
   await expect(page.locator('#lgall')).not.toHaveAttribute('open');
   await page.locator('#lgall summary').click();
   await expect(page.locator('#lgall')).toHaveAttribute('open','');
   await page.locator('#lgall summary').click();
   const body=page.locator('#body');
   await expect(body).not.toHaveClass(/lock/);
   const bounds=await body.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,overflow:el.scrollHeight>el.clientHeight,viewport:innerHeight}));
   expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewport+1);
   expect(bounds.overflow).toBeTruthy();
   await page.getByRole('button',{name:'Luftbild'}).click();
   await expect(page.getByRole('button',{name:'Luftbild'})).toHaveAttribute('aria-pressed','true');
   await expect(page.getByRole('button',{name:'Karte grau'})).toHaveAttribute('aria-pressed','false');
   await page.getByRole('checkbox',{name:'Überlagerungen (Linien)'}).check();
   await expect(page.getByRole('checkbox',{name:'Überlagerungen (Linien)'})).toBeChecked();
   const range=page.getByRole('slider',{name:'Transparenz Zonenplan'});
   await range.fill('55');
   await expect(page.locator('#opvalue')).toHaveText('55 %');
   expect(await body.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
   const handle=page.locator('#handle');
   await handle.press('Enter');
   await expect.poll(()=>page.locator('#sheet').evaluate(el=>el.getBoundingClientRect().top)).toBeLessThan(100);
   await handle.press('Enter');
   await expect(body).toHaveJSProperty('inert',true);
   await handle.press('Enter');
   await expect(body).toHaveJSProperty('inert',false);
   await page.getByRole('button',{name:'Schliessen'}).click();
   await expect(layers).toHaveAttribute('aria-expanded','false');
  });
 }
});
