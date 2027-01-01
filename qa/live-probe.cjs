// A real-service smoke probe, independent of deterministic browser fixtures.
const Q=require('../quality.js'),{spawnSync}=require('node:child_process');
const origin='https://6jkw57kngm-cyber.github.io',eg='CH175477670846';
const lon=8.5537,lat=47.7013,r=6378137;
const query=Q.pointQuery({x:r*lon*Math.PI/180,y:r*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))});
async function probe(name,url,validate){
 try{
  const response=await fetch(url,{headers:{Origin:origin},signal:AbortSignal.timeout(20000)});
  const cors=response.headers.get('access-control-allow-origin');
  const body=await response.text(),valid=response.ok&&validate(body);
  console.log(JSON.stringify({service:name,http:response.status,cors,valid}));
  if(name.startsWith('ÖREB')&&valid){
   const code="import sys,json,xml.etree.ElementTree as E\nroot=E.fromstring(sys.stdin.read()); local=lambda e:e.tag.rsplit('}',1)[-1]; re=next((x for x in root.iter() if local(x)=='RealEstate'),None); r=[x for x in re.iter() if local(x)=='RestrictionOnLandownership'] if re is not None else []; print(json.dumps({'realEstateFields':[local(x) for x in re] if re is not None else [],'restrictions':len(r),'restrictionFields':sorted({local(y) for x in r for y in x})}))";
   const diagnostic=spawnSync('python3',['-c',code],{input:body,encoding:'utf8'});if(diagnostic.status===0)console.log(diagnostic.stdout.trim());
  }
  if(!valid||(cors!=='*'&&cors!==origin))process.exitCode=1;
 }catch(error){console.log(JSON.stringify({service:name,error:error.message}));process.exitCode=1}
}
Promise.all([
 probe('ÖREB XML ganze Parzelle',Q.extractUrl(eg),text=>text.includes(eg)&&/RealEstate/.test(text)),
 probe('WMS Punkt, vier Ebenen','https://geodienste.ch/db/npl_nutzungsplanung_v1_2_0/deu?'+query,text=>!/ServiceException|ExceptionReport/i.test(text)&&(/Bezeichnung_Typ_kommunal|Bezeichnung_Typ_kantonal|keine Treffer|no results/i.test(text)))
]);
