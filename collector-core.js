(function(root){'use strict';
const IG=typeof module!=='undefined'?require('./instagram-core.js'):root.InstagramCore;
function create(meta,includeReplies){return{format:3,meta,includeReplies:!!includeReplies,status:'running',parentsDone:false,parentCursor:'',parentCursorType:'min_id',parentSeen:[],children:[],queuedParents:[],pages:0,total:0,startedAt:new Date().toISOString(),lastError:''}}
function request(c){if(!c.parentsDone)return{parentId:'',cursor:c.parentCursor,cursorType:c.parentCursorType};const q=c.children[0];return q?{parentId:q.parent,cursor:q.cursor,cursorType:q.cursorType}:null}
function applyPage(collection,existing,data){
 if(data.status==='fail')throw Error('Instagram не разрешил получить эту страницу комментариев.');
 const c=structuredClone(collection),req=request(c);if(!req)throw Error('Все доступные страницы уже обработаны.');
 const child=!!req.parentId,p=IG.parsePage(data,child?'children':'parents',req.parentId);
 const seen=child?c.children[0].seen:c.parentSeen;
 if(p.cursor&&seen.includes(p.cursor))throw Error('Instagram повторил указатель страницы. Сбор остановлен, чтобы не выдать неполную базу за полную.');
 const items=IG.merge(existing,p.items.filter(x=>c.includeReplies||!x.isReply));
 if(Number.isFinite(p.total)&&p.total>0)c.total=Math.max(c.total,p.total);c.pages++;
 if(child){if(p.cursor){Object.assign(c.children[0],{cursor:p.cursor,cursorType:p.cursorType});c.children[0].seen.push(p.cursor)}else c.children.shift();}
 else{
  if(c.includeReplies)for(const q of p.children)if(!c.queuedParents.includes(q.parent)){c.queuedParents.push(q.parent);c.children.push(q);}
  if(p.cursor){c.parentCursor=p.cursor;c.parentCursorType=p.cursorType;c.parentSeen.push(p.cursor)}else c.parentsDone=true;
 }
 if(c.parentsDone&&!c.children.length){c.status='done';c.finishedAt=new Date().toISOString();}
 return{collection:c,items};
}
const api={create,request,applyPage};root.CollectorCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
