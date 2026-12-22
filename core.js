/* Deсятка. Local selection and normalization. No network requests. */
(function(root){
'use strict';
const aliases={user:['username','user_name','user name','author_username','author username','owner.username','user.username','ник instagram','никнейм','ник автора','логин пользователя','ник','логин','имя пользователя','пользователь','nickname','user','author','автор','profile_url','profile url','author_url','user_url','ссылка на профиль','профиль автора','профиль'],name:['full_name','full name','display_name','display name','owner.full_name','user.full_name','author_name','author name','имя автора','имя победителя','имя','фио','name'],text:['comment','text','comment text','comment_text','комментарий','текст','текст комментария','сообщение'],id:['comment_id','comment id','id комментария','id','pk'],reply:['is_reply','is reply','reply','ответ','это ответ'],parent:['parent_id','parent_comment_id','reply_to_comment_id','reply_to','in_reply_to_id'],url:['comment_url','comment url','permalink','ссылка на комментарий','url'],userid:['user_id','author_id','telegram_id','telegram_user_id','user.id','owner.id','owner.pk'],platform:['platform','source_platform','площадка','соцсеть'],profile:['profile_url','profile url','author_url','ссылка на профиль'],created:['posted_at_utc','created_at','date','дата'],source:['source_url','post_url','источник пост'],identity:['identity_status']};
const clean=v=>String(v??'').replace(/^\uFEFF/,'').trim();
function username(v){let s=clean(v);if(/^(?:www\.)?instagram\.com\//i.test(s))s='https://'+s;if(/^https?:\/\//i.test(s)){try{const u=new URL(s),parts=u.pathname.split('/').filter(Boolean);if(!/(^|\.)instagram\.com$/i.test(u.hostname)||parts.length!==1||['p','reel','reels','tv','stories','accounts','explore','direct'].includes(parts[0].toLowerCase()))return '';s=parts[0]}catch{return ''}}return s.replace(/^@/,'').trim()}
function validUsername(v){return /^[a-zA-Z0-9._]{1,30}$/.test(username(v))}
function tgUsername(v){let raw=clean(v);if(/^https?:\/\//i.test(raw)){try{const u=new URL(raw);if(u.protocol!=='https:'||!['t.me','telegram.me'].includes(u.hostname)||!/^\/[A-Za-z][A-Za-z0-9_]{0,31}\/?$/.test(u.pathname))return '';raw=u.pathname.replace(/\//g,'')}catch{return ''}}raw=raw.replace(/^@/,'');return /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(raw)?raw:''}
function validParticipant(p){if(p.platform!=='telegram')return validUsername(p.user);return p.identityStatus!=='unresolved'&&(/^[1-9]\d{0,19}$/.test(clean(p.authorId))||!!tgUsername(p.username))}
function personLabel(p){if(typeof p==='string')return p.startsWith('@')?p:'@'+p;if(p.platform==='telegram')return p.username?'@'+p.username:p.displayName||('Telegram ID '+p.authorId);return '@'+p.user}
function profileUrl(v){if(v&&typeof v==='object'){if(v.platform==='telegram'){const nick=tgUsername(v.username);if(nick)return 'https://t.me/'+nick;return /^[1-9]\d{0,19}$/.test(clean(v.authorId))?'tg://user?id='+v.authorId:''}v=v.user}const name=username(v);return validUsername(name)?'https://www.instagram.com/'+encodeURIComponent(name)+'/':''}
function key(v){return username(v).toLowerCase()}
function flatten(obj,prefix='',out={}){for(const [k,v]of Object.entries(obj||{})){const n=prefix?prefix+'.'+k:k;if(v&&typeof v==='object'&&!Array.isArray(v))flatten(v,n,out);else out[n]=Array.isArray(v)?v.map(x=>typeof x==='object'?JSON.stringify(x):x).join(' '):v}return out}
function detect(headers,kind){const norm=s=>clean(s).toLowerCase().replace(/[\s_.-]+/g,'');const hs=headers.map(norm);for(const alias of aliases[kind]||[]){const i=hs.indexOf(norm(alias));if(i>=0)return i}return -1}
function toBool(v){return v===true||v===1||/^(true|yes|1|да)$/i.test(clean(v))}
function normalize(rows,headers,ui,ti,header=true,ni=detect(headers,'name')){
const id=detect(headers,'id'),ri=detect(headers,'reply'),pi=detect(headers,'parent'),ur=detect(headers,'url'),platformCol=detect(headers,'platform'),aid=detect(headers,'userid'),pr=detect(headers,'profile'),created=detect(headers,'created'),source=detect(headers,'source');
let bad=0,duplicates=0,invalid=0;const invalidSamples=[],rejected=[],seen=new Set(),items=[];
for(let i=header?1:0;i<rows.length;i++){
 const r=rows[i];if(!r||!r.some(x=>clean(x)))continue;
 const raw=clean(r[ui]),explicit=platformCol>=0?clean(r[platformCol]).toLowerCase():'',platform=explicit==='telegram'||explicit==='tg'||[raw,pr>=0?r[pr]:'',ur>=0?r[ur]:'',source>=0?r[source]:''].some(v=>/^(?:https:\/\/(?:t\.me|telegram\.me)\/|tg:\/\/user\?)/i.test(clean(v)))||id>=0&&/^telegram:/.test(clean(r[id]))?'telegram':'instagram';
 const cid=id<0?'':clean(r[id]),displayName=ni>=0&&ni!==ui&&ni!==ti?clean(r[ni]):'';
 let item;
 if(platform==='telegram'){
  let profileId='';try{const u=new URL(clean(pr>=0?r[pr]:''));if(u.protocol==='tg:'&&u.hostname==='user')profileId=u.searchParams.get('id')||''}catch{}const username=tgUsername(raw)||tgUsername(pr>=0?r[pr]:''),rawId=aid>=0?clean(r[aid]):'',authorId=/^[1-9]\d{0,19}$/.test(rawId)?rawId:/^[1-9]\d{0,19}$/.test(profileId)?profileId:'';
  item={platform,user:username||displayName||('Telegram ID '+authorId),username,authorId,displayName,identityStatus:authorId||username?'identified':'unresolved'};
  if(!validParticipant(item)){invalid++;if(invalidSamples.length<3)invalidSamples.push(i+1);rejected.push({row:i+1,displayName,reason:'telegram_missing_identity'});continue}
  item.key=authorId?'telegram:id:'+authorId:'telegram:user:'+username.toLowerCase();
 }else{
  if(!raw){bad++;rejected.push({row:i+1,displayName,reason:'empty_author'});continue}const user=username(raw);if(!validUsername(user)){invalid++;if(invalidSamples.length<3)invalidSamples.push(i+1);rejected.push({row:i+1,displayName,reason:'invalid_username'});continue}
  item={platform,user,key:key(user),displayName};
 }
 const dedupId=platform+':'+cid;if(cid&&seen.has(dedupId)){duplicates++;continue}if(cid)seen.add(dedupId);
 items.push({...item,row:i+1,profileUrl:profileUrl(item),text:ti<0?'':clean(r[ti]),id:cid,isReply:(ri>=0&&toBool(r[ri]))||(pi>=0&&!!clean(r[pi])&&!/^(null|none|0|false|—|-)$/i.test(clean(r[pi]))),parentId:pi>=0?clean(r[pi]):'',url:ur<0?'':clean(r[ur]),createdAt:created<0?'':clean(r[created]),sourceUrl:source<0?'':clean(r[source])});
}
return{items,bad,duplicates,invalid,invalidSamples,rejected,replyKnown:ri>=0||pi>=0}}

function winnerContacts(winners,times=[]){return winners.map((p,i)=>({place:i+1,displayName:p.displayName||'',username:p.platform==='telegram'?p.username||'':username(p.user),profileUrl:profileUrl(p),comment:p.text||'',contactStatus:'',notes:'',sourceRow:p.row,commentId:p.id||'',revealedAt:times[i]||'',platform:p.platform||'instagram',authorId:p.authorId||'',commentUrl:p.url||''}))}
function eligible(items,settings){const ex=new Set((settings.excluded||'').split(/[\s,;]+/).filter(Boolean).map(key));const term=(settings.keyword||'').trim().toLowerCase();return items.filter(p=>!ex.has(p.key)&&!ex.has(key(p.platform==='telegram'?p.username||'':p.user))&&(!term||p.text.toLowerCase().includes(term))&&(!settings.replies||!p.isReply))}
function randomInt(n,fill){if(!Number.isSafeInteger(n)||n<1||n>0x100000000)throw Error('Некорректный размер базы');const a=new Uint32Array(1),limit=0x100000000-(0x100000000%n);do{(fill||(v=>crypto.getRandomValues(v)))(a)}while(a[0]>=limit);return a[0]%n}
function select(items,count,mode,fill){let pool;if(mode==='authors'){const groups=new Map();for(const x of items)if(!groups.has(x.key))groups.set(x.key,x);pool=[...groups.values()]}else pool=items.slice();if(new Set(pool.map(x=>x.key)).size<count)throw Error('Недостаточно разных авторов');const out=[];for(let i=0;i<count;i++){const p=pool[randomInt(pool.length,fill)];out.push({...p});pool=pool.filter(x=>x.key!==p.key)}return out}
function csvCell(v){const s=String(v??'');return '"'+(/^[\s]*[=+@\-\t\r]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"'}
const api={clean,username,validUsername,tgUsername,validParticipant,personLabel,profileUrl,key,flatten,detect,normalize,winnerContacts,eligible,randomInt,select,csvCell};root.LuckyCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
