const {test}=require('node:test'),assert=require('node:assert/strict');
const TG=require('../telegram-core.js'),T=require('../extension/telegram.js'),C=require('../core.js'),S=require('../source-export.js'),E=require('../winner-export.js'),XLSX=require('../vendor/xlsx.full.min.js'),R=require('../reel-renderer.js');
test('Telegram post links normalize to one public thread and reject private chats, invites and lookalikes',()=>{
 for(const url of ['https://t.me/my_channel/123?comment=789','https://telegram.me/my_channel/123','https://t.me/s/my_channel/123']){const p=TG.post(url);assert.equal(p.url,'https://t.me/my_channel/123');assert.equal(p.platform,'telegram');assert.equal(T.post(url).url,p.url);}
 for(const url of ['https://t.me/c/12345/99','https://t.me/+invite','https://evil.test/channel/123','https://t.me.evil.test/channel/123','http://t.me/channel/123','https://t.me/channel','https://t.me/proxy/123'])assert.throws(()=>TG.post(url));
});
test('Telegram pages merge idempotently; repeated/backwards cursors never lose the saved state',()=>{
 let c={meta:TG.post('https://t.me/my_channel/123'),includeReplies:true,pages:0,total:0,status:'running'},items=[];
 const a={platform:'telegram',id:'telegram:my_channel/123:100',user:'anna',username:'anna',key:'telegram:user:anna',text:'one'};
 ({collection:c,items}=TG.applyPage(c,items,{items:[a],cursor:'100',total:2,topId:'9'}));assert.equal(c.telegramTopId,'9');
 const snap=JSON.stringify({c,items});assert.throws(()=>TG.applyPage(c,items,{items:[],cursor:'100'}));assert.equal(JSON.stringify({c,items}),snap);
 ({collection:c,items}=TG.applyPage(c,items,{items:[a,{...a,id:'telegram:my_channel/123:99'}],cursor:''}));assert.equal(items.length,2);assert.equal(c.status,'running');
 ({collection:c,items}=TG.applyPage(c,items,{items:[],cursor:'',exhausted:true}));assert.equal(c.status,'done');assert.deepEqual(items.map(p=>p.row),[2,3]);
});
test('95 initial comments without a more control continue through all 403, including overlapping pages',()=>{
 const all=Array.from({length:403},(_,i)=>({platform:'telegram',id:'telegram:ewaproduct/5916:'+(1001+i),user:'author_'+i,username:'author_'+i,key:'telegram:user:author_'+i,text:'Комментарий '+i,isReply:i%4===0}));
 let c={meta:TG.post('https://t.me/ewaproduct/5916'),includeReplies:true,pages:0,total:0,status:'running'},items=[];
 ({collection:c,items}=TG.applyPage(c,items,{items:all.slice(-95),cursor:'1404',total:403}));
 assert.equal(items.length,95);assert.equal(c.status,'running');
 for(let safety=0;safety<20;safety++){
  const page=all.filter(p=>BigInt(p.id.split(':').at(-1))<BigInt(c.telegramCursor)).slice(-50);
  ({collection:c,items}=TG.applyPage(c,items,{items:page,cursor:'',total:403,exhausted:!page.length}));
  if(c.status==='done'||c.status==='partial')break;
 }
 assert.equal(c.status,'done');assert.equal(items.length,403);assert.equal(c.telegramReadCount,403);assert.equal(c.completeness,'matches_counter');assert.equal(new Set(items.map(p=>p.id)).size,403);assert.ok(c.pages>2);
});
test('An exhausted API with 95 out of 403 is explicitly partial, never a successful completed export',()=>{
 const items=Array.from({length:95},(_,i)=>({platform:'telegram',id:'tg:'+i,user:'u'+i}));
 const {collection:c,items:retained}=TG.applyPage({meta:TG.post('https://t.me/ewaproduct/5916'),includeReplies:true,pages:1,total:403,status:'running',telegramCursor:'100'},items,{items:[],cursor:'',exhausted:true});
 assert.equal(c.status,'partial');assert.equal(c.completeness,'partial');assert.equal(retained.length,95);assert.match(c.lastError,/95 из 403/);assert.equal(c.finishedAt,undefined);
});
test('Legacy falsely completed Telegram exports can resume without deleting any of the 95 saved rows',()=>{
 const items=Array.from({length:95},(_,i)=>({id:'tg:'+i})),old={meta:TG.post('https://t.me/ewaproduct/5916'),includeReplies:true,pages:1,total:403,status:'done',finishedAt:'old',telegramSeen:['old']};
 const fixed=TG.recover(old,items);assert.equal(fixed.status,'paused');assert.equal(fixed.telegramCursor,'');assert.equal(fixed.finishedAt,undefined);assert.equal(fixed.telegramReadCount,95);assert.equal(old.status,'done');assert.equal(items.length,95);
});
test('Completeness counts all fetched Telegram replies even when the file intentionally excludes nested replies',()=>{
 const page=Array.from({length:8},(_,i)=>({platform:'telegram',id:'tg:'+(i+1),isReply:i%2===0}));
 let result=TG.applyPage({meta:TG.post('https://t.me/ewaproduct/5916'),includeReplies:false,pages:0,total:8,status:'running'},[],{items:page,cursor:'1'});
 result=TG.applyPage(result.collection,result.items,{items:[],cursor:'',exhausted:true});
 assert.equal(result.collection.status,'done');assert.equal(result.collection.telegramReadCount,8);assert.equal(result.items.length,4);
});
test('The same Excel exports and imports both platforms; equal Telegram names with distinct IDs never merge',()=>{
 const items=[{platform:'telegram',user:'Анна',username:'',displayName:'Анна',authorId:'1001',identityStatus:'identified',key:'telegram:id:1001',text:'Участвую',id:'tg:1',url:'https://t.me/channel/1?comment=100',row:2},{platform:'telegram',user:'Анна',username:'',displayName:'Анна',authorId:'1002',identityStatus:'identified',key:'telegram:id:1002',text:'=Текст, а не формула',id:'tg:2',row:3},{platform:'telegram',user:'anna',username:'anna',displayName:'Анна',authorId:'1003',key:'telegram:id:1003',text:'Telegram',id:'shared',row:4},{user:'anna',displayName:'Анна',key:'anna',text:'Instagram',id:'shared',row:5}];
 const wb=S.createWorkbook(XLSX,items,null,'comments'),data=XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),read=XLSX.read(data,{type:'buffer'}),sheet=read.Sheets['Комментарии'],rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
 const h=rows[0],result=C.normalize(rows,h,C.detect(h,'user'),C.detect(h,'text'),true,C.detect(h,'name'));
 assert.equal(result.invalid,0);assert.equal(result.items.length,4);assert.equal(new Set(result.items.map(p=>p.key)).size,4);
 assert.equal(result.items[0].user,'Анна');assert.equal(C.profileUrl(result.items[0]),'tg://user?id=1001');assert.equal(C.profileUrl(result.items[2]),'https://t.me/anna');assert.equal(C.profileUrl(result.items[3]),'https://www.instagram.com/anna/');
 assert.equal(sheet.D3.f,undefined);assert.equal(result.items[1].text,items[1].text);
 const winners=C.select(result.items,4,'authors',arr=>arr[0]=0),contacts=C.winnerContacts(winners),excel=E.createWorkbook(XLSX,contacts),out=XLSX.utils.sheet_to_json(excel.Sheets['Победители для связи'],{header:1});
 assert.equal(out[1][10],'telegram');assert.equal(out[1][11],'1001');assert.equal(out[1][12],items[0].url);assert.equal(out[1][2],'');
});
test('Telegram name-only authors stay in the document as unresolved, and cannot silently become raffle identities',()=>{
 const item={platform:'telegram',user:'Одинаковое имя',displayName:'Одинаковое имя',username:'',authorId:'',identityStatus:'unresolved',text:'Участвую',id:'tg:anon',row:2};assert.equal(C.validParticipant(item),false);assert.equal(C.profileUrl(item),'');
 const wb=S.createWorkbook(XLSX,[item],null),rows=XLSX.utils.sheet_to_json(wb.Sheets['Комментарии'],{header:1,defval:''}),h=rows[0];assert.equal(rows[1][h.indexOf('identity_status')],'unresolved');
 const result=C.normalize(rows,h,0,3,true,1);assert.equal(result.invalid,1);assert.equal(result.items.length,0);
});
test('Widget parameters only target the public read endpoint; Telegram sessions omit credentials',async()=>{
 const html='<form><input value="c123_public" name="peer"><input name="top_msg_id" value="99"><input name="discussion_hash" value="public_token"></form><script>TWidgetAuth.init({"api_url":"https:\\/\\/t.me\\/api\\/method?api_hash=public"});</script>';
 const context=T.context(html);assert.equal(context.top_msg_id,'99');assert.equal(context.peer,'c123_public');assert.throws(()=>T.context(html.replace('t.me\\/api','evil.test\\/api')));
 const saved=global.fetch,calls=[];global.fetch=async(url,options)=>{calls.push({url,options});return{ok:true,status:200,url,text:async()=>options.method?'{"ok":true,"comments_html":"<div></div>"}':html}};
 try{const session={...T.post('https://t.me/my_channel/123')};const first=await T.page(session);assert.equal(first.initial,true);const next=await T.page(session,'100');assert.equal(next.initial,false);assert.equal(calls.length,2);assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[1].options.credentials,'omit');const body=new URLSearchParams(calls[1].options.body);assert.equal(body.get('method'),'loadComments');assert.equal(body.get('before_id'),'100');assert.equal(body.get('peer'),'c123_public');}
 finally{global.fetch=saved}
});
test('Telegram winner and rolling labels use the person, and never fabricate Instagram handles',()=>{
 const p={platform:'telegram',user:'Анна',username:'',displayName:'Анна',authorId:'1001',text:'Участвую'},labels=[];
 const ctx=new Proxy({fillText:(s)=>labels.push(String(s)),measureText:s=>({width:String(s).length*16})},{get:(o,k)=>k in o?o[k]:(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 R.draw(ctx,1080,1920,{winners:[p],rolling:[p]},{phase:'spin',index:0,progress:1});assert.ok(labels.includes('Анна'));assert.equal(labels.some(s=>s.includes('@Анна')),false);
 R.draw(ctx,1080,1920,{winners:[p]},{phase:'winner',index:0});assert.ok(labels.includes('Telegram · ID 1001'));assert.equal(labels.some(s=>s.includes('instagram.com')),false);
});
test('Repeated Telegram pages repair missing authors without duplicating comments or erasing an earlier reliable identity',()=>{
 const old={platform:'telegram',id:'telegram:ewaproduct/5916:101',key:'telegram:unresolved:ewaproduct/5916:101',user:'Автор без имени',displayName:'',username:'',authorId:'',identityStatus:'unresolved',text:'Заявка ID 309286',row:2};
 const c={meta:TG.post('https://t.me/ewaproduct/5916'),includeReplies:true,pages:1,total:1,telegramCursor:'200'};
 const next={...old,displayName:'Ольга',authorId:'9001'};
 const result=TG.applyPage(c,[old],{items:[next],cursor:'101',peerId:'1234'});
 assert.equal(result.items.length,1);assert.equal(result.items[0].authorId,'9001');assert.equal(result.items[0].displayName,'Ольга');assert.equal(result.items[0].key,'telegram:id:9001');assert.equal(result.items[0].text,old.text);assert.equal(result.collection.telegramPeerId,'1234');assert.equal(C.validParticipant(result.items[0]),true);
 assert.equal(TG.mergeAuthor(result.items[0],old).authorId,'9001');assert.equal(TG.mergeAuthor(result.items[0],old).displayName,'Ольга');assert.throws(()=>TG.mergeAuthor(result.items[0],{authorId:'9002'}));
});
test('Telegram Web repairs only exact saved message IDs, preserves comments and keeps same-name senders distinct',()=>{
 const c={meta:TG.post('https://t.me/ewaproduct/5916')};
 const items=[101,102,103].map(id=>({platform:'telegram',id:'telegram:ewaproduct/5916:'+id,key:'unresolved:'+id,identityStatus:'unresolved',text:'Макарова Елена ID 309286',row:id-99}));
 const rows=[{messageId:'101',authorId:'9001',displayName:'Елена'},{messageId:'102',authorId:'9002',displayName:'Елена'},{messageId:'103',authorId:'-1009003',displayName:'Канал'},{messageId:'999',authorId:'9004',displayName:'Не участник'}];
 const r=TG.applyWebAuthors(items,rows,c);assert.equal(r.items.length,3);assert.equal(r.matched,3);assert.equal(r.unresolved,1);assert.equal(r.items[0].authorId,'9001');assert.equal(r.items[1].authorId,'9002');assert.notEqual(r.items[0].key,r.items[1].key);assert.equal(r.items[2].authorId,'');assert.equal(items[0].authorId,undefined);assert.equal(r.items[0].text,items[0].text);
 const wb=S.createWorkbook(XLSX,r.items,c),out=XLSX.utils.sheet_to_json(wb.Sheets['Комментарии'],{header:1,defval:''});assert.equal(out[1][1],'Елена');assert.equal(out[1][10],'9001');assert.equal(out[1][3],items[0].text);
});
