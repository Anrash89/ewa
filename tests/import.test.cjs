const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../core.js'),S=require('../source-export.js'),X=require('../vendor/xlsx.full.min.js');
const h=['username','full_name','profile_url','comment','comment_id','is_reply','parent_comment_id','posted_at_utc','row','platform','author_id','comment_url','source_url','identity_status'];
const rows=[h,['anna_test','Тест А','https://t.me/anna_test','Один','telegram:test_channel/123:11',false,'','',2,'telegram','','https://t.me/test_channel/123?comment=11','https://t.me/test_channel/123','identified'],['','Тест Б','','Два','telegram:test_channel/123:12',false,'','',3,'telegram','','https://t.me/test_channel/123?comment=12','https://t.me/test_channel/123','unresolved'],['max_test','Тест В','https://t.me/max_test','Три','telegram:test_channel/123:13',false,'','',4,'telegram','','https://t.me/test_channel/123?comment=13','https://t.me/test_channel/123','identified']];
test('Known Telegram authors survive name-only rows; rejection details are exact and names never become IDs',()=>{
 const r=C.normalize(rows,h,0,3,true,1);assert.equal(r.items.length,2);assert.equal(r.rejected.length,1);assert.equal(r.rejected[0].row,3);assert.equal(r.rejected[0].reason,'telegram_missing_identity');assert.equal(r.items[0].platform,'telegram');assert.ok(r.items.every(p=>!p.authorId));
});
test('Import requires a separate exclusion checkbox and records the omitted rows',()=>{
 const nodes={},notices=[],box={LuckyCore:C,C,rows,headers:h,state:{items:[],run:null},pendingImport:true,pendingFileName:'test.xlsx',busy:false,page:0,$:id=>nodes[id]??(nodes[id]={value:({'colUser':'0','colText':'3','colName':'1'})[id]||'',checked:id==='hasHeader'}),toast:t=>notices.push(t),showImportIssues:()=>{},updateImportPreview:()=>{},render:()=>{},save:()=>{}};
 vm.createContext(box);const src=fs.readFileSync(require.resolve('../app.js'),'utf8');vm.runInContext(src.slice(src.indexOf('function importResult()'),src.indexOf('function showImportIssues('))+src.slice(src.indexOf('function applyRows('),src.indexOf('function downloadRejectedRows(')),box);
 vm.runInContext('applyRows()',box);assert.equal(box.state.items.length,0);assert.equal(box.pendingImport,true);assert.match(notices.at(-1),/Без автора: 1/);
 nodes.excludeUnidentified.checked=true;vm.runInContext('applyRows()',box);assert.equal(box.state.items.length,2);assert.equal(box.pendingImport,false);assert.equal(box.state.importReport.excludedRows,1);assert.equal(box.state.importReport.sourceRows,3);assert.equal(box.state.importReport.excluded[0].row,3);
 const wb=S.createWorkbook(X,box.state.items,null,'test.xlsx',box.state.importReport),info=X.utils.sheet_to_json(wb.Sheets['Информация'],{header:1});assert.equal(info.find(r=>r[0]==='Исключено без автора с подтверждением')[1],1);
});
test('Telegram ID-only and profile-only files do not become Instagram accounts',()=>{
 const head=['full_name','author_id','comment','source_url'],data=[head,['Тест','9001','Участвую','https://t.me/test_channel/123']];
 const r=C.normalize(data,head,1,2,true,0);assert.equal(r.items[0].authorId,'9001');assert.equal(r.items[0].platform,'telegram');
 const head2=['username','full_name','profile_url','comment'],r2=C.normalize([head2,['','Тест','https://t.me/anna_test','Участвую']],head2,0,3,true,1);assert.equal(r2.items[0].platform,'telegram');assert.equal(r2.items[0].username,'anna_test');
 const r3=C.normalize([head2,['','Тест','tg://user?id=9002','Участвую']],head2,0,3,true,1);assert.equal(r3.items[0].authorId,'9002');
});
test('Clearing a completed or pending base resets imports and winners, then persists an empty session',async()=>{
 const nodes={},box={busy:false,collecting:false,videoWorker:null,state:{items:[{user:'demo_test'}],run:{revealed:1},settings:{count:10},collection:{status:'done'},importReport:{excludedRows:1}},book:{old:true},rows:[['old']],headers:['old'],page:5,pendingImport:true,pendingFileName:'old.xlsx',$:id=>nodes[id]??(nodes[id]={value:'old',checked:true,close(){this.closed=true}}),settings:()=>({count:10}),render:()=>{},save:async()=>{box.saved=structuredClone(box.state)},toast:t=>box.notice=t,resetVideo:()=>box.videoReset=true,sourcePanel:p=>box.panel=p};
 vm.createContext(box);const src=fs.readFileSync(require.resolve('../app.js'),'utf8');vm.runInContext(src.slice(src.indexOf('async function clearBase()'),src.indexOf("$('clearBase').onclick=")),box);await vm.runInContext('clearBase()',box);
 assert.equal(box.state.items.length,0);assert.equal(box.state.run,null);assert.equal(box.state.collection,null);assert.equal(box.pendingImport,false);assert.equal(box.book,null);assert.equal(box.rows.length,0);assert.equal(box.saved.items.length,0);assert.equal(box.panel,'file');assert.equal(nodes.clearBaseDialog.closed,true);assert.equal(box.videoReset,true);
});
