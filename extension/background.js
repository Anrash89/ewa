'use strict';
if(typeof importScripts==='function')importScripts('telegram.js','telegram-web.js');
const VERSION='4.3.0',STUDIO='https://anrash89.github.io/ewa/';
function trusted(sender){try{const u=new URL(sender.url);return sender.frameId===0&&Number.isInteger(sender.tab?.id)&&u.origin==='https://anrash89.github.io'&&u.pathname.startsWith('/ewa/')}catch{return false}}
function safePost(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.hostname!=='www.instagram.com'||u.username||u.password||u.port||!/^\/(p|reel|tv)\/[A-Za-z0-9_-]{5,32}\/$/.test(u.pathname))throw Error('Нужна ссылка на пост или Reels Instagram.');
 const shortcode=u.pathname.split('/')[2],chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';let id=0n;
 for(const char of shortcode)id=id*64n+BigInt(chars.indexOf(char));
 return {url:u.origin+u.pathname,mediaId:id.toString()};
}
async function waitForTab(tabId){
 const deadline=Date.now()+18000;
 for(;;){const tab=await chrome.tabs.get(tabId);if(tab.status==='complete')return tab;if(Date.now()>deadline)throw Error('Страница ещё загружается. Дождитесь загрузки и нажмите «Продолжить сбор».');await new Promise(r=>setTimeout(r,300));}
}
async function pageFetch(params){
 // Executed in the selected Instagram tab. Authentication stays within Instagram.
 if(location.origin!=='https://www.instagram.com')return{ok:false,error:'Нужна открытая вкладка Instagram.'};
 const {mediaId,parentId='',cursor='',cursorType='min_id'}=params;
 if(!/^\d{1,30}$/.test(mediaId)||parentId&&!/^\d{1,30}$/.test(parentId)||typeof cursor!=='string'||cursor.length>4096||!['min_id','max_id'].includes(cursorType))return{ok:false,error:'Некорректные параметры страницы комментариев.'};
 const suffix=parentId?`comments/${parentId}/child_comments/`:'comments/';
 const url=new URL(`/api/v1/media/${mediaId}/${suffix}`,location.origin);
 url.searchParams.set('can_support_threading','true');url.searchParams.set('permalink_enabled','false');
 if(parentId)url.searchParams.set('max_id','');if(cursor)url.searchParams.set(cursorType,cursor);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
 try{
  const response=await fetch(url.href,{credentials:'include',headers:{'X-IG-App-ID':'936619743392459','Accept':'application/json'},signal:controller.signal});
  const raw=await response.text();
  if(response.status===429)return{ok:false,code:'rate_limit',error:'Instagram ограничил частоту запросов. Собранные комментарии сохранены. Продолжите позднее.'};
  if(response.status===401||response.status===403||/\/(accounts\/login|challenge|checkpoint)\//.test(response.url||''))return{ok:false,code:'instagram_access',error:'Откройте Instagram, проверьте вход и сообщения аккаунта, затем продолжите сбор.'};
  if(!response.ok)return{ok:false,error:`Instagram ответил HTTP ${response.status}. Сбор остановлен, данные сохранены.`};
  if(!raw.trim().startsWith('{'))return{ok:false,code:'instagram_access',error:'Вместо комментариев открылась страница Instagram. Проверьте вход во вкладке Instagram.'};
  // Quote long numeric IDs before parsing, so no digit is lost to floating-point rounding.
  const data=JSON.parse(raw.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,x=>/^\d{16,}$/.test(x)?'"'+x+'"':x));
  if(/login_required|checkpoint_required|challenge_required|feedback_required/.test(String(data.message||'')))return{ok:false,code:'instagram_access',error:'Instagram требует вход или проверку аккаунта. Завершите её в Instagram, затем продолжите сбор.'};
  if(data.status==='fail')return{ok:false,error:'Instagram не разрешил получить эту страницу комментариев. Сбор остановлен.'};
  function comment(c){const user=c.user||c.owner||{};return{pk:String(c.pk??c.id??''),text:String(c.text??''),user:{username:String(user.username||''),full_name:String(user.full_name||'')},created_at:c.created_at,child_comment_count:c.child_comment_count,preview_child_comments:(c.preview_child_comments||[]).map(r=>{const u=r.user||r.owner||{};return{pk:String(r.pk??r.id??''),text:String(r.text??''),user:{username:String(u.username||''),full_name:String(u.full_name||'')},created_at:r.created_at}})}}
  const clean={};
  for(const key of ['next_min_id','next_max_id','has_more_comments','has_more_headload_comments','has_more_tail_child_comments','has_more_head_child_comments','comment_count','total_comment_count'])if(data[key]!==undefined)clean[key]=data[key];
  if(Array.isArray(data.comments))clean.comments=data.comments.map(comment);
  if(Array.isArray(data.child_comments))clean.child_comments=data.child_comments.map(comment);
  return{ok:true,text:JSON.stringify(clean)};
 }catch(error){return{ok:false,error:error.name==='AbortError'?'Instagram не ответил за 25 секунд. Данные сохранены, можно продолжить сбор.':'Не удалось прочитать страницу комментариев. Проверьте вкладку Instagram и продолжите сбор.'};}
 finally{clearTimeout(timer);}
}
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:STUDIO}));
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(!trusted(sender)){respond({ok:false,error:'Сборщик доступен только на странице Десятки.'});return;}
 if(msg?.action==='ping'){respond({ok:true,version:VERSION});return;}
 (async()=>{
  const p=msg?.payload||{},key='ewa-session:'+sender.tab.id;
  if(msg.action==='web-open'){
   const post=TelegramTransport.post(p.url);
   let session=(await chrome.storage.session.get(key))[key];
   if(session?.platform!=='telegram'||session.url!==post.url||!session.telegramContext){session={...post};await TelegramTransport.page(session);}
   const c=session.telegramContext,peerId=c.peer.match(/^c([1-9]\d{0,14})(?:_|$)/)?.[1];
   if(!peerId)throw Error('Не удалось определить ID публичной группы обсуждения Telegram.');
   const chatId=(-(1000000000000n+BigInt(peerId))).toString(),target='https://web.telegram.org/a/?ewa_reader='+Date.now()+'#'+chatId+'_'+c.top_msg_id;
   const tabs=await chrome.tabs.query({url:'https://web.telegram.org/a/*'});
   if(tabs.length>1)throw Error('Оставьте одну вкладку Telegram Web A, чтобы выбрать нужный аккаунт. Затем повторите чтение.');
   const tab=tabs[0]?await chrome.tabs.update(tabs[0].id,{url:target,active:false}):await chrome.tabs.create({url:target,active:false});
   await chrome.storage.session.set({[key]:session,[key+':web']:{tabId:tab.id,peerId,topId:c.top_msg_id}});
   await waitForTab(tab.id);return{ok:true,tabId:tab.id,peerId,topId:c.top_msg_id};
  }
  if(msg.action==='web-page'){
   const ws=(await chrome.storage.session.get(key+':web'))[key+':web'];
   if(!ws||ws.tabId!==p.tabId)throw Error('Сначала нажмите «Прочитать авторов из Telegram Web A».');
   if(!['up','down'].includes(p.direction))throw Error('Неверное направление чтения Telegram.');
   const result=await chrome.scripting.executeScript({target:{tabId:ws.tabId},world:'ISOLATED',func:TelegramWeb.read,args:[{peerId:ws.peerId,topId:ws.topId,direction:p.direction}]});
   return result[0]?.result||{ok:false,error:'Не удалось прочитать авторов Telegram Web.'};
  }
  if(msg.action==='open'){
   const telegram=/^https:\/\/(?:t\.me|www\.t\.me|telegram\.me)\//i.test(p.url||''),post=telegram?TelegramTransport.post(p.url):{...safePost(p.url),platform:'instagram'};
   const targetUrl=post.widgetUrl||post.url,tabs=await chrome.tabs.query({url:telegram?'https://t.me/*':'https://www.instagram.com/*'});
   const existing=tabs.find(t=>{try{return new URL(t.url).origin===new URL(targetUrl).origin&&new URL(t.url).pathname===new URL(targetUrl).pathname&&(!telegram||new URL(t.url).searchParams.get('discussion')==='1')}catch{return false}});
   const tab=existing||await chrome.tabs.create({url:targetUrl,active:false});
   await chrome.storage.session.set({[key]:{...post,tabId:tab.id,mediaId:post.mediaId,url:post.url}});
   await waitForTab(tab.id);return{ok:true,tabId:tab.id};
  }
  const session=(await chrome.storage.session.get(key))[key];
  if(!session)throw Error('Откройте публикацию кнопкой «Собрать комментарии».');
  if(msg.action==='focus'){await chrome.tabs.update(session.tabId,{active:true});return{ok:true};}
  if(msg.action!=='page')throw Error('Неизвестная команда сборщика.');
  if(p.tabId!==session.tabId||p.mediaId!==session.mediaId)throw Error('Ссылка изменилась. Запустите сбор выбранной публикации заново.');
  if(session.platform==='telegram'){const result=await TelegramTransport.page(session,p.cursor||'');await chrome.storage.session.set({[key]:session});return result;}
  const tab=await waitForTab(session.tabId);
  if(!tab.url?.startsWith('https://www.instagram.com/'))throw Error('Вкладка Instagram закрыта или перешла на другой сайт.');
  let actual;try{actual=safePost(tab.url)}catch{throw Error('Откройте вкладку Instagram, завершите вход или проверку и вернитесь к выбранному посту.')}
  if(actual.mediaId!==session.mediaId)throw Error('Во вкладке открыта другая публикация. Вернитесь к выбранному посту и продолжите сбор.');
  const result=await chrome.scripting.executeScript({target:{tabId:session.tabId},world:'MAIN',func:pageFetch,args:[p]});
  return result[0]?.result||{ok:false,error:'Instagram не вернул страницу комментариев.'};
 })().then(respond).catch(error=>respond({ok:false,error:error.message}));return true;
});
