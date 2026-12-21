const {test}=require('node:test'),assert=require('node:assert/strict');
const IG=require('../instagram-core.js'),C=require('../collector-core.js'),Export=require('../source-export.js'),XLSX=require('../vendor/xlsx.full.min.js');
const meta=IG.post('https://www.instagram.com/p/ABCDEF/?igsh=test');
const comment=(pk,user,text='Участвую')=>({pk,user:{username:user,full_name:'Автор '+user},text,created_at:1795000000});

test('Parents and all paginated replies survive duplicates, pause and serialized resume',()=>{
 let c=C.create(meta,true),items=[];
 const first={comments:[{...comment('11','anna'),child_comment_count:3,preview_child_comments:[comment('12','boris')]}],has_more_comments:true,next_min_id:'PAGE2',comment_count:5};
 ({collection:c,items}=C.applyPage(c,items,first));
 assert.equal(items.length,2);assert.equal(c.status,'running');assert.equal(C.request(c).cursor,'PAGE2');
 c.status='paused';({c,items}=JSON.parse(JSON.stringify({c,items})));c.status='running';
 ({collection:c,items}=C.applyPage(c,items,{comments:[{...comment('11','anna'),child_comment_count:3},comment('21','kate')]}));
 assert.equal(C.request(c).parentId,'11');assert.equal(items.length,3);assert.equal(c.children.length,1);
 ({collection:c,items}=C.applyPage(c,items,{child_comments:[comment('12','boris'),comment('13','daria')],has_more_tail_child_comments:true,next_max_id:'REPLIES2'}));
 assert.deepEqual(C.request(c),{parentId:'11',cursor:'REPLIES2',cursorType:'max_id'});
 ({collection:c,items}=C.applyPage(c,items,{child_comments:[comment('14','max')]}));
 assert.equal(c.status,'done');assert.equal(c.pages,4);assert.equal(C.request(c),null);assert.equal(items.length,5);
 assert.deepEqual(items.map(p=>p.row),[2,3,4,5,6]);assert.equal(items.filter(p=>p.isReply).length,3);assert.equal(items.find(p=>p.id==='14').parentId,'11');
});
test('A repeated page or a changed response never advances saved cursors or loses collected rows',()=>{
 const first=C.applyPage(C.create(meta,true),[],{comments:[comment('1','anna')],has_more_comments:true,next_min_id:'NEXT'});
 const snapshot=JSON.stringify(first);
 assert.throws(()=>C.applyPage(first.collection,first.items,{comments:[comment('2','max')],has_more_comments:true,next_min_id:'NEXT'}),/повторил/);
 assert.throws(()=>C.applyPage(first.collection,first.items,{comments:[],has_more_comments:true}),/не отдаёт указатель/);
 assert.throws(()=>C.applyPage(first.collection,first.items,{status:'fail'}));assert.equal(JSON.stringify(first),snapshot);
});
test('Replies can be excluded while all primary comments are retained',()=>{
 const {collection,items}=C.applyPage(C.create(meta,false),[],{comments:[{...comment('1','anna'),child_comment_count:5,preview_child_comments:[comment('2','max')]}]});
 assert.equal(collection.status,'done');assert.equal(collection.children.length,0);assert.equal(items.length,1);assert.equal(items[0].isReply,false);
});
test('Excel preserves 11000 author/comment pairs, exact IDs, profile links and literal formulas',()=>{
 const items=Array.from({length:11000},(_,i)=>({user:'author_'+i,displayName:'Имя '+i,text:i?'Комментарий '+i:'=HYPERLINK("https://example.test")',id:'1791234567890123456'+i,parentId:i?'':'999',isReply:!i,createdAt:'2026-12-21T10:00:00.000Z',row:i+2}));
 const c={...C.create(meta,true),pages:12,total:12000,status:'error',lastError:'Проверьте вход в Instagram'};
 const wb=Export.createWorkbook(XLSX,items,c),bytes=XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),read=XLSX.read(bytes,{type:'buffer'}),sheet=read.Sheets['Комментарии'];
 const rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
 assert.equal(rows.length,11001);assert.equal(rows[1][0],items[0].user);assert.equal(rows[11000][3],items[10999].text);assert.equal(rows[1][4],items[0].id);assert.equal(rows[1][5],true);
 assert.equal(sheet.D2.f,undefined);assert.equal(rows[1][3],items[0].text);assert.equal(sheet.C2.l.Target,'https://www.instagram.com/author_0/');
 const info=XLSX.utils.sheet_to_json(read.Sheets['Информация'],{header:1});assert.ok(info.some(r=>r[1]===meta.url));assert.ok(info.some(r=>r[1]===c.lastError));assert.ok(info.some(r=>r[1]===11000));
});
