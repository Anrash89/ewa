(function(root){'use strict';
// Executed in the isolated extension world. Only visible message DOM is read.
function read(params,doc=document,where=location){
 if(where.origin!=='https://web.telegram.org'||!where.pathname.startsWith('/a/'))return{ok:false,error:'Нужен Telegram Web A: https://web.telegram.org/a/'};
 const peerId=String(params.peerId||''),topId=String(params.topId||'');
 if(!/^[1-9]\d{0,14}$/.test(peerId)||!/^[1-9]\d{0,14}$/.test(topId)||!['up','down'].includes(params.direction))return{ok:false,error:'Некорректное обсуждение Telegram.'};
 const chatId=(-(1000000000000n+BigInt(peerId))).toString(),hash=where.hash.slice(1).split('?')[0];
 if(hash!==chatId+'_'+topId&&hash!==chatId+'_'+topId+'_thread')return{ok:false,error:'В Telegram открыто другое обсуждение. Вернитесь на сайт и повторите чтение авторов.'};
 const visible=el=>!!el.getClientRects().length;
 const lists=[...doc.querySelectorAll('.MessageList')].filter(visible);
 if(lists.length!==1)return{ok:true,pending:true,rows:[],hint:'Дождитесь загрузки комментариев в Telegram Web A. Если видна форма входа — войдите и повторите чтение.'};
 const list=lists[0],rows=[];
 for(const el of list.querySelectorAll('.Message[data-message-id]')){
  const messageId=el.getAttribute('data-message-id');if(!/^[1-9]\d{0,14}$/.test(messageId||'')||messageId===topId)continue;
  const group=el.closest('.sender-group-container');
  // SenderGroupContainer's own Avatar is outside its Message children. Forward/reply avatars are excluded.
  const avatars=group?[...group.querySelectorAll('[data-peer-id]')].filter(n=>!n.closest('.Message')):[];
  const ids=[...new Set(avatars.map(n=>n.getAttribute('data-peer-id')).filter(Boolean))];
  const authorId=ids.length===1&&/^[1-9]\d{0,19}$/.test(ids[0])?ids[0]:'';
  const names=group?[...group.querySelectorAll('.Message .message-title .sender-title')].filter(n=>!n.closest('.forwarded-message,.message-subheader,.via-sender,.reply,.embedded-message')):[];
  const displayName=(avatars.find(n=>n.getAttribute('aria-label'))?.getAttribute('aria-label')||names[0]?.textContent||'').trim();
  rows.push({messageId,authorId,displayName});
 }
 if(!rows.length)return{ok:true,pending:true,rows:[],hint:'В обсуждении пока не загружены комментарии. Откройте их в Telegram Web A и повторите чтение.'};
 const atTop=list.scrollTop<=4,atBottom=list.scrollHeight-list.clientHeight-list.scrollTop<=4;
 const step=Math.max(150,Math.floor(list.clientHeight*.65));
 list.scrollTo({top:params.direction==='up'?Math.max(0,list.scrollTop-step):Math.min(list.scrollHeight,list.scrollTop+step),behavior:'instant'});
 return{ok:true,rows,atTop,atBottom};
}
const api={read};root.TelegramWeb=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
