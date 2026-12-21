(function(root){'use strict';
function post(value){const u=new URL(value);const m=u.pathname.match(/^\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{2,31})\/([1-9]\d{0,14})\/?$/);if(u.protocol!=='https:'||!['t.me','www.t.me','telegram.me'].includes(u.hostname)||u.username||u.password||u.port||!m)throw Error('Для Telegram нужна ссылка на пост открытого канала: https://t.me/channel/123');const url=`https://t.me/${m[1]}/${m[2]}`;return{platform:'telegram',url,widgetUrl:url+'?embed=1&discussion=1&comments_limit=100',mediaId:m[2]}}
function context(html){
 const values={};
 function decode(s){return s.replace(/&#(x[0-9a-f]+|\d+);|&(amp|quot|apos|lt|gt);/gi,(all,num,name)=>num?String.fromCodePoint(parseInt(num.replace(/^x/i,''),/^x/i.test(num)?16:10)):({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'})[name.toLowerCase()])}
 for(const tag of html.match(/<input\b[^>]*>/gi)||[]){const attrs={};for(const match of tag.matchAll(/([\w-]+)\s*=\s*("([^"]*)"|'([^']*)')/g))attrs[match[1].toLowerCase()]=decode(match[3]??match[4]);if(['peer','top_msg_id','discussion_hash'].includes(attrs.name))values[attrs.name]=attrs.value||'';}
 const apiMatch=html.match(/"api_url"\s*:\s*("(?:\\.|[^"\\])*")/);
 if(!values.peer||!/^\d{1,15}$/.test(values.top_msg_id||'')||!values.discussion_hash||!apiMatch)throw Error('Telegram не отдал публичное обсуждение. У поста могут быть отключены комментарии, канал закрыт или формат страницы изменился.');
 const api=new URL(JSON.parse(apiMatch[1]),'https://t.me');
 if(api.origin!=='https://t.me'||api.pathname!=='/api/method'||api.username||api.password)throw Error('Неподдерживаемый адрес обсуждения Telegram.');
 return{...values,apiUrl:api.href};
}
async function textRequest(url,options={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),25000);
 try{const response=await fetch(url,{...options,credentials:'omit',signal:ctrl.signal});const text=await response.text();
  if(response.url&&new URL(response.url).origin!=='https://t.me')throw Error('Telegram перенаправил запрос за пределы публичного обсуждения.');
  if(response.status===429)throw Error('Telegram ограничил частоту запросов. Полученные комментарии сохранены, продолжите позднее.');
  if(!response.ok)throw Error(`Telegram ответил HTTP ${response.status}. Сбор остановлен, данные сохранены.`);
  return text;
 }catch(e){if(e.name==='AbortError')throw Error('Telegram не ответил за 25 секунд. Можно продолжить сбор.');throw e}finally{clearTimeout(timer)}
}
async function page(session,cursor=''){
 if(typeof cursor!=='string'||cursor&&!/^[1-9]\d{0,14}$/.test(cursor))throw Error('Некорректный указатель страницы Telegram.');
 let initialHtml='';
 if(!session.telegramContext){initialHtml=await textRequest(session.widgetUrl);session.telegramContext=context(initialHtml);}
 if(!cursor){if(!initialHtml)initialHtml=await textRequest(session.widgetUrl);return{ok:true,platform:'telegram',html:initialHtml,initial:true};}
 const c=session.telegramContext,body=new URLSearchParams({method:'loadComments',peer:c.peer,top_msg_id:c.top_msg_id,discussion_hash:c.discussion_hash,before_id:cursor});
 const raw=await textRequest(c.apiUrl,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','X-Requested-With':'XMLHttpRequest'},body:body.toString()});
 let data;try{data=JSON.parse(raw)}catch{throw Error('Telegram вернул некорректную страницу комментариев.')}
 if(!data.ok||typeof data.comments_html!=='string')throw Error('Telegram не разрешил получить следующую страницу обсуждения. Полученные комментарии сохранены.');
 return{ok:true,platform:'telegram',html:data.comments_html,initial:false};
}
const api={post,context,page};root.TelegramTransport=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
