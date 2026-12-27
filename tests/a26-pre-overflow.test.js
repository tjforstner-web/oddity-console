const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
test('A26 intelligence pre outputs wrap, no page widening',()=>{
 const css=fs.readFileSync(path.join(__dirname,'..','site/assets/intelligence.css'),'utf8');
 for(const id of ['#native-output','#stewardship-output','#evaluation-output']) assert.ok(css.includes(id),id);
 assert.match(css,/#native-output,#stewardship-output,#evaluation-output\{[^}]*white-space:pre-wrap[^}]*overflow-wrap:anywhere[^}]*max-width:100%/);
});
