const http=require('node:http'), fs=require('node:fs')
const types={svg:'image/svg+xml',js:'text/javascript',css:'text/css',html:'text/html',woff2:'font/woff2'}
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname
 const path=p==='/'?'public/index.html':/^\/(strings\.bin|acoustic\.sf2|riff\.svg|language\.js|(?:tabs|app|studio|tuner)(?:\.en)?\.js|style(?:\.en)?\.css|index\.en\.html|icons\.js)$/.test(p)?'public'+p:/^\/lib\/(alphaTab\.min\.js|(?:font|soundfont)\/[\w.-]+\.[\w]+)$/.test(p)?'node_modules/@coderline/alphatab/dist/'+p.slice(5):null
 if(!path||!fs.existsSync(path)){res.writeHead(404).end();return}
 res.setHeader('Content-Type',types[path.split('.').pop()]||'application/octet-stream')
 fs.createReadStream(path).pipe(res)
}).listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port
 console.log(url)
 if(!process.env.TEST_ONLY)require('node:child_process').exec('start "" '+url)
})
module.exports=server

