const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),allowed=new Set(['index.html','app.js','quality.js','theme.js']);
http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
 if(!allowed.has(name)){res.writeHead(404);res.end();return}
 res.setHeader('content-type',name.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8');
 fs.createReadStream(path.join(root,name)).pipe(res);
}).listen(4173,'127.0.0.1');
