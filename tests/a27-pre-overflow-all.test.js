const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
test('A27 every intelligence pre wraps, no phone page widening',()=>{
 const css=fs.readFileSync(path.join(__dirname,'..','site/assets/intelligence.css'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'..','site/intelligence/index.html'),'utf8');
 const ids=[...html.matchAll(/<pre[^>]*id="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(ids.length>=10,ids.join(','));
 // generic pre rule must exist (covers ce-history, platform-panel,
 // evaluation-writer-output missed by A26 id list, plus future pres)
 assert.match(css,/(^|\n)pre\{[^}]*white-space:pre-wrap[^}]*overflow-wrap:anywhere[^}]*max-width:100%[^}]*box-sizing:border-box/);
});
