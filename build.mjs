import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
mkdirSync('dist/server',{recursive:true});mkdirSync('dist/.openai',{recursive:true});
const read=f=>readFileSync(f,'utf8');
const html=read('web/index.html').replace('/*STYLE*/',()=>read('web/style.css')+'\n'+read('web/release.css')).replace('/*APP*/',()=>read('web/release.js')+'\n'+read('web/app.js'));
const server=['security','records','recovery','api'].map(n=>read('worker/'+n+'.js')).join('\n');
writeFileSync('dist/server/index.js','const HTML='+JSON.stringify(html)+';\n'+server);
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
