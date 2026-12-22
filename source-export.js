(function(root){'use strict';
const C=typeof module!=='undefined'?require('./core.js'):root.LuckyCore;
function createWorkbook(XLSX,items,collection,fileName='',importReport=null){
 const wb=XLSX.utils.book_new();
 const rows=[['username','full_name','profile_url','comment','comment_id','is_reply','parent_comment_id','posted_at_utc','row','platform','author_id','comment_url','source_url','identity_status'],...items.map(p=>[p.platform==='telegram'?p.username||'':p.user,p.displayName||'',C.profileUrl(p),p.text,p.id||'',!!p.isReply,p.parentId||'',p.createdAt||'',p.row,p.platform||'instagram',p.authorId||'',p.url||'',p.sourceUrl||collection?.meta?.url||'',C.validParticipant(p)?'identified':'unresolved'])];
 const comments=XLSX.utils.aoa_to_sheet(rows);comments['!cols']=[{wch:24},{wch:28},{wch:48},{wch:75},{wch:25},{wch:12},{wch:25},{wch:28},{wch:9}];
 for(let i=1;i<rows.length;i++){const cell=comments['C'+(i+1)];if(cell&&rows[i][2])cell.l={Target:rows[i][2]};}
 XLSX.utils.book_append_sheet(wb,comments,'Комментарии');
 const labels={done:'Доступные страницы собраны',paused:'Пауза',partial:'Сбор неполный',error:'Сбор остановлен',running:'Сбор идёт'};
 const info=[['Источник',collection?.meta?.url||fileName],['Строк в исходном импорте',importReport?.sourceRows??items.length],['Исключено без автора с подтверждением',importReport?.excludedRows||0],['Номера исключённых строк',(importReport?.excluded||[]).map(p=>p.row).join(', ')],['Статус',collection?labels[collection.status]||collection.status:'Импорт файла'],['Комментариев выгружено',items.length],['Без надёжного ID или ника автора',items.filter(p=>!C.validParticipant(p)).length],['Основных комментариев',items.filter(p=>!p.isReply).length],['Ответов',items.filter(p=>p.isReply).length],['Собирать ответы',collection?collection.includeReplies:'См. столбец is_reply'],['Счётчик источника',collection?.total||'Не передан'],['Прочитано из источника до фильтра ответов',collection?.telegramReadCount??items.length],['Страниц обработано',collection?.pages||''],['Полнота',collection?.completeness==='partial'?'Выгрузка неполная: число полученных комментариев меньше счётчика источника.':collection?.completeness==='matches_counter'?'Количество прочитанных комментариев совпало со счётчиком источника на момент сбора.':'Полнота не подтверждена независимым источником.'],['Последняя остановка',collection?.lastError||''],['Источник восстановления авторов',collection?.authorImport?.source||''],['Дата проверки авторов',collection?.authorImport?.date||''],['Дата выгрузки',new Date().toISOString()]];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(info),'Информация');return wb;
}
const api={createWorkbook};root.SourceExport=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
