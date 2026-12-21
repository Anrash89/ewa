(function(root){'use strict';
function post(value){
 let u;try{u=new URL(value)}catch{throw Error('Вставьте полную ссылку на пост Telegram: https://t.me/channel/123')}
 if(u.protocol!=='https:'||!['t.me','telegram.me','www.t.me'].includes(u.hostname)||u.username||u.password||u.port)throw Error('Нужна ссылка на пост публичного Telegram-канала.');
 const match=u.pathname.match(/^\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{2,31})\/([1-9]\d{0,14})\/?$/);
 if(!match||['joinchat','share','proxy','socks','login','addstickers'].includes(match[1].toLowerCase()))throw Error('Поддерживается ссылка на пост открытого канала: https://t.me/channel/123. Закрытые /c/ и приглашения не подходят.');
 const channel=match[1],messageId=match[2],url=`https://t.me/${channel}/${messageId}`;
 return{platform:'telegram',channel,messageId,mediaId:messageId,shortcode:channel+'/'+messageId,url,widgetUrl:url+'?embed=1&discussion=1&comments_limit=100'};
}
function readWidget(html,meta,initial=true,Parser=root.DOMParser){
 if(typeof html!=='string'||html.length>5*1024*1024)throw Error('Telegram вернул некорректную страницу обсуждения.');
 const doc=new Parser().parseFromString(html,'text/html');
 const form=doc.querySelector('form.js-new_message_form');
 if(initial&&!form)throw Error('У публикации нет доступного публичного обсуждения или Telegram не отдал комментарии. Закрытые каналы этим сборщиком не поддерживаются.');
 const topId=form?.querySelector('input[name="top_msg_id"]')?.getAttribute('value')||meta.telegramTopId||'';
 const cursorNode=doc.querySelector('.js-messages_more[data-before],.tme_messages_more[data-before],.tgme_post_discussion [data-before]'),markupCursor=cursorNode?.getAttribute('data-before')||'';
 if(markupCursor&&!/^[1-9]\d{0,14}$/.test(markupCursor))throw Error('Telegram изменил указатель страницы. Сбор остановлен.');
 const header=doc.querySelector('.js-header')?.textContent||'',countMatch=header.match(/([\d\s\u00a0]+)\s*(?:comments?|комментар|ответ)/i),total=countMatch?Number(countMatch[1].replace(/\s/g,'')):0;
 function bodyText(el){if(!el)return'';const copy=el.cloneNode(true);for(const n of copy.querySelectorAll('script,style,.js-reply_tpl,.tgme_widget_message_reply'))n.remove();for(const n of copy.querySelectorAll('br'))n.replaceWith(doc.createTextNode('\n'));for(const n of copy.querySelectorAll('img[alt]'))n.replaceWith(doc.createTextNode(n.getAttribute('alt')));return copy.textContent.trim()}
 const items=[];
 for(const message of doc.querySelectorAll('.tgme_widget_message[data-post-id]')){
  const messageId=message.getAttribute('data-post-id');if(!/^[1-9]\d{0,14}$/.test(messageId||''))throw Error('Комментарий Telegram не содержит ID.');
  const bubble=[...message.children].find(n=>n.classList.contains('tgme_widget_message_bubble'));if(!bubble)continue;
  const authorBox=[...bubble.children].find(n=>n.classList.contains('tgme_widget_message_author'));
  const author=authorBox?.querySelector('.tgme_widget_message_author_name'),name=(author?.textContent||'').trim();
  let username='',authorId='';
  const href=author?.getAttribute('href')||'';
  try{const u=new URL(href,'https://t.me');if(u.protocol==='https:'&&u.hostname==='t.me'&&/^\/[A-Za-z][A-Za-z0-9_]{0,31}\/?$/.test(u.pathname))username=u.pathname.replace(/\//g,'');if(u.protocol==='tg:'&&u.hostname==='user'&&/^\d+$/.test(u.searchParams.get('id')||''))authorId=u.searchParams.get('id')}catch{}
  // Only author-specific attributes are accepted; the message's peer is the discussion group.
  const avatar=message.querySelector('.tgme_widget_message_user_photo');
  for(const el of [author,authorBox,avatar])if(el){
   const id=el.getAttribute('data-user-id')||el.getAttribute('data-author-id')||'',peer=el.getAttribute('data-peer')||'';
   if(/^[1-9]\d{0,19}$/.test(id))authorId=id;
   const m=peer.match(/^u(\d{1,20})(?:_|$)/);if(m)authorId=m[1];
   try{const u=new URL(el.getAttribute('href')||'','https://t.me');if(u.protocol==='tg:'&&u.hostname==='user'&&/^[1-9]\d{0,19}$/.test(u.searchParams.get('id')||''))authorId=u.searchParams.get('id')}catch{}
  }
  const textEl=[...bubble.children].find(n=>n.classList.contains('js-message_text')&&n.classList.contains('tgme_widget_message_text'));
  const text=bodyText(textEl),media=!text&&bubble.querySelector('.tgme_widget_message_photo_wrap,.tgme_widget_message_video_player,.tgme_widget_message_document_wrap,.tgme_widget_message_sticker_wrap,.tgme_widget_message_voice_player');
  const reply=[...bubble.children].find(n=>n.classList.contains('js-reply_to')&&!n.classList.contains('js-reply_tpl')),parentId=reply?.getAttribute('data-reply-to')||'';
  const commentUrl=meta.url+'?comment='+messageId,identityStatus=authorId||username?'identified':'unresolved';
  items.push({platform:'telegram',user:username||name||'Автор без имени',username,authorId,displayName:name,identityStatus,key:authorId?'telegram:id:'+authorId:username?'telegram:user:'+username.toLowerCase():'telegram:unresolved:'+meta.shortcode+':'+messageId,profileUrl:username?'https://t.me/'+username:authorId?'tg://user?id='+authorId:'',text:text||(media?'[Комментарий с медиа без текста]':'[Комментарий без текста]'),id:'telegram:'+meta.shortcode+':'+messageId,isReply:!!parentId&&parentId!==topId,parentId,createdAt:message.querySelector('.tgme_widget_message_date time[datetime]')?.getAttribute('datetime')||'',url:commentUrl,sourceUrl:meta.url});
 }
 const ids=items.map(p=>BigInt(p.id.split(':').at(-1))),oldestId=ids.length?ids.reduce((a,b)=>a<b?a:b).toString():'',newestId=ids.length?ids.reduce((a,b)=>a>b?a:b).toString():'';
 // Widget HTML can omit its "more" control even when earlier comments exist.
 // Start the read endpoint at newest+1, then walk backwards until it returns an empty page.
 const cursor=initial&&newestId?(BigInt(newestId)+1n).toString():markupCursor||oldestId;
 return{items,cursor,total,topId,oldestId,newestId,exhausted:!items.length&&!markupCursor};
}
function applyPage(collection,existing,p){
 if(!p||!Array.isArray(p.items))throw Error('Неверный формат комментариев Telegram.');
 const c=structuredClone(collection);c.telegramSeen=c.telegramSeen||[];
 const ids=p.items.map(item=>String(item.id||'').split(':').at(-1)).filter(id=>/^[1-9]\d{0,14}$/.test(id));
 const fallback=ids.length?ids.reduce((a,b)=>BigInt(a)<BigInt(b)?a:b):'';
 const cursor=p.cursor||fallback;
 if(cursor&&(c.telegramSeen.includes(cursor)||c.telegramCursor&&BigInt(cursor)>=BigInt(c.telegramCursor)))throw Error('Telegram повторил страницу обсуждения. Полученные комментарии сохранены.');
 const fetched=new Set(c.telegramFetchedIds||existing.map(item=>item.id));
 const seen=new Set(existing.map(p=>p.id)),items=existing.slice();
 for(const item of p.items){if(!item.id||item.platform!=='telegram')throw Error('Комментарий Telegram не содержит источника или ID.');fetched.add(item.id);if(!seen.has(item.id)&& (c.includeReplies||!item.isReply)){seen.add(item.id);items.push({...item,row:items.length+2});}}
 c.telegramFetchedIds=[...fetched];c.telegramReadCount=fetched.size;c.telegramParserVersion='4.1.0';
 if(p.topId)c.telegramTopId=p.topId;c.telegramCursor=cursor;if(cursor)c.telegramSeen.push(cursor);if(p.total>0)c.total=Math.max(c.total,p.total);c.pages++;
 if(!cursor){
  if(c.total>0&&fetched.size<c.total){c.status='partial';c.completeness='partial';delete c.finishedAt;c.lastError=`Получено ${fetched.size} из ${c.total}. Telegram не вернул более ранние комментарии. Выгрузка неполная; данные сохранены. Можно повторить продолжение позднее.`;}
  else{c.status='done';c.completeness=c.total>0?'matches_counter':'unverified';c.finishedAt=new Date().toISOString();}
 }else{c.status='running';c.completeness='in_progress';}
 return{collection:c,items};
}
function recover(collection,items){
 const c=structuredClone(collection);
 if(c.meta?.platform!=='telegram'||c.telegramParserVersion==='4.1.0')return c;
 c.telegramParserVersion='4.1.0';c.telegramFetchedIds=items.map(item=>item.id);c.telegramReadCount=new Set(c.telegramFetchedIds).size;
 c.telegramCursor='';c.telegramSeen=[];c.status='paused';c.completeness='unverified';delete c.finishedAt;
 c.lastError='Сборщик обновлён: можно продолжить проверку предыдущих страниц. Полученные комментарии сохранятся, дубли не добавятся.';
 return c;
}
const api={post,readWidget,applyPage,recover};root.TelegramCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
