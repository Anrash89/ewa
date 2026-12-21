const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../extension/background.js'),'utf8');
function harness(body='{"comments":[]}',status=200){
 let listener,request,calls=0,executed=0;const stored={};
 const sender={url:'https://anrash89.github.io/ewa/',frameId:0,tab:{id:5}};
 const box={URL,AbortController,setTimeout,clearTimeout,location:{origin:'https://www.instagram.com'},chrome:{action:{onClicked:{addListener(){}}},runtime:{onMessage:{addListener:cb=>listener=cb}},storage:{session:{get:async k=>({[k]:stored[k]}),set:async x=>Object.assign(stored,x)}},tabs:{query:async()=>[],create:async()=>({id:42}),get:async()=>({id:42,url:'https://www.instagram.com/p/ABCDEF/',status:'complete'}),update:async()=>{}},scripting:{executeScript:async()=>{executed++;return[{result:{ok:true,text:body}}]}}},fetch:async(url,options)=>{calls++;request={url,options};return{status,ok:status>=200&&status<300,url,text:async()=>body}}};
 vm.createContext(box);vm.runInContext(source,box);
 return{box,sender,get request(){return request},get calls(){return calls},get executed(){return executed},send:(action,payload={},s=sender)=>new Promise(resolve=>listener({action,payload},s,resolve))};
}
test('Requests stay on Instagram and export only comment fields, full names and exact IDs',async()=>{
 const h=harness('{"comments":[{"pk":1791234567890123456,"text":"login_required is literal comment text","user":{"username":"anna","full_name":"Анна","email":"not-exported"},"preview_child_comments":[{"pk":1791234567890123457,"text":"ответ","user":{"username":"max","full_name":"Максим"}}]}],"viewer":"discard","next_min_id":"NEXT"}');
 const r=await h.box.pageFetch({mediaId:'123',cursor:'PAGE2',cursorType:'min_id'});assert.equal(r.ok,true);
 const d=JSON.parse(r.text);assert.equal(d.comments[0].pk,'1791234567890123456');assert.equal(d.comments[0].user.full_name,'Анна');assert.equal(d.comments[0].user.email,undefined);assert.equal(d.viewer,undefined);assert.equal(d.comments[0].preview_child_comments[0].pk,'1791234567890123457');
 assert.equal(new URL(h.request.url).origin,'https://www.instagram.com');assert.equal(new URL(h.request.url).searchParams.get('min_id'),'PAGE2');assert.equal(h.request.options.credentials,'include');
});
test('Replies start with empty max_id; untrusted parameters are rejected before any fetch',async()=>{
 const h=harness('{"child_comments":[]}');await h.box.pageFetch({mediaId:'123',parentId:'456'});const u=new URL(h.request.url);assert.equal(u.pathname,'/api/v1/media/123/comments/456/child_comments/');assert.equal(u.searchParams.get('max_id'),'');
 const r=await h.box.pageFetch({mediaId:'123/../../accounts'});assert.equal(r.ok,false);assert.equal(h.calls,1);
});
test('Rate limits and login/checkpoint challenges stop without retry or claiming completion',async()=>{
 for(const [status,body,code] of [[429,'{}','rate_limit'],[403,'{}','instagram_access'],[200,'{"message":"checkpoint_required","status":"fail"}','instagram_access'],[200,'<html>Log in</html>','instagram_access']]){
  const h=harness(body,status),r=await h.box.pageFetch({mediaId:'123'});assert.equal(r.ok,false);assert.equal(r.code,code);assert.equal(h.calls,1);
 }
});
test('Other projects on the same GitHub origin and embedded frames cannot use the extension',async()=>{
 const h=harness();
 for(const url of ['https://evil.test/','https://anrash89.github.io/other/','https://anrash89.github.io/ewa-evil/','http://anrash89.github.io/ewa/'])assert.equal((await h.send('ping',{}, {...h.sender,url})).ok,false);
 assert.equal((await h.send('ping',{}, {...h.sender,frameId:1})).ok,false);assert.equal((await h.send('ping')).version,'4.3.0');
});
test('Only the post and Instagram tab opened by this studio tab can be read',async()=>{
 const h=harness();assert.equal((await h.send('page',{tabId:42,mediaId:'17314053'})).ok,false);
 const open=await h.send('open',{url:'https://www.instagram.com/p/ABCDEF/'});assert.equal(open.ok,true);assert.equal(open.tabId,42);
 assert.equal((await h.send('page',{tabId:99,mediaId:'17314053'})).ok,false);assert.equal((await h.send('page',{tabId:42,mediaId:'999'})).ok,false);
 assert.equal((await h.send('page',{tabId:42,mediaId:'17314053'})).ok,true);assert.equal(h.executed,1);
 assert.equal((await h.send('page',{tabId:42,mediaId:'17314053'},{...h.sender,tab:{id:6}})).ok,false);
 assert.equal((await h.send('open',{url:'https://www.instagram.com.evil.test/p/ABCDEF/'})).ok,false);
});
test('Telegram uses the selected public discussion and keeps its cursor scoped to the studio session',async()=>{
 const T=require('../extension/telegram.js'),h=harness();let received;
 h.box.TelegramTransport={post:T.post,page:async(session,cursor)=>{received={session,cursor};return{ok:true,platform:'telegram',html:'<div></div>',initial:false}}};
 assert.equal((await h.send('open',{url:'https://t.me/sample_channel/123'})).ok,true);
 const result=await h.send('page',{tabId:42,mediaId:'123',cursor:'99'});assert.equal(result.ok,true);assert.equal(received.session.platform,'telegram');assert.equal(received.session.url,'https://t.me/sample_channel/123');assert.equal(received.cursor,'99');
 assert.equal((await h.send('page',{tabId:42,mediaId:'999',cursor:'99'})).ok,false);
});

test('Telegram Web opens only the discussion verified by its public widget and pins the reader to the studio tab',async()=>{
 const T=require('../extension/telegram.js'),h=harness();let target,params;
 h.box.TelegramTransport={post:T.post,page:async session=>{session.telegramContext={peer:'c1234_public',top_msg_id:'99'};return{ok:true}}};
 h.box.TelegramWeb={read:()=>{}};
 h.box.chrome.tabs.create=async p=>{target=p.url;return{id:50}};
 h.box.chrome.scripting.executeScript=async p=>{params=p;return[{result:{ok:true,rows:[]}}]};
 const result=await h.send('web-open',{url:'https://t.me/sample_channel/123',peerId:'attacker'});assert.equal(result.ok,true);assert.equal(result.peerId,'1234');assert.equal(result.topId,'99');assert.equal(new URL(target).origin,'https://web.telegram.org');assert.equal(new URL(target).hash,'#-1000000001234_99');
 assert.equal((await h.send('web-page',{tabId:51,direction:'up'})).ok,false);
 assert.equal((await h.send('web-page',{tabId:50,direction:'up'},{...h.sender,tab:{id:6}})).ok,false);
 assert.equal((await h.send('web-page',{tabId:50,direction:'up'})).ok,true);assert.equal(params.world,'ISOLATED');assert.equal(params.args[0].peerId,'1234');assert.equal(params.args[0].topId,'99');
});
