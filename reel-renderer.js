(function(root){
'use strict';
const palettes={paper:{bg:'#fcfcfc',ink:'#202227',accent:'#e74c42',muted:'#696a72',line:'#dcdee2',tint:'#f4eeed'},ink:{bg:'#202227',ink:'#f7f7f8',accent:'#d7ef83',muted:'#b6b8c1',line:'#50515a',tint:'#34372e'},blue:{bg:'#eef3ff',ink:'#16396b',accent:'#2957d6',muted:'#536882',line:'#ccd6e4',tint:'#e0e8f7'}};
const clamp=v=>Math.max(0,Math.min(1,v)),ease=v=>1-Math.pow(1-clamp(v),4);
function personLabel(p){if(typeof p==='string')return p.startsWith('@')?p:'@'+p;return p?.platform==='telegram'?(p.username?'@'+p.username:p.displayName||p.user):'@'+(p?.user||'участник')}
function text(ctx,s,x,y,size,weight=500,color,align='left'){ctx.fillStyle=color;ctx.font=`${weight} ${size}px Onest, sans-serif`;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(String(s),x,y)}
function fit(ctx,s,width,size,min=28){ctx.font=`550 ${size}px Onest`;while(ctx.measureText(s).width>width&&size>min){size-=2;ctx.font=`550 ${size}px Onest`}return size}
function wrap(ctx,s,width,max=3){const words=String(s).split(/\s+/),lines=[];let line='';for(const w of words){if(ctx.measureText(line+(line?' ':'')+w).width>width&&line){lines.push(line);line=w;if(lines.length>=max)break}else line+=(line?' ':'')+w}if(lines.length<max&&line)lines.push(line);if(lines.length===max&&words.join(' ').length>lines.join(' ').length)lines[max-1]=lines[max-1].replace(/.{0,3}$/,'…');return lines}
function lines(ctx,s,x,y,width,size,max,color,lineHeight=1.12){ctx.font=`550 ${size}px Onest`;const ls=wrap(ctx,s,width,max);ls.forEach((l,i)=>text(ctx,l,x,y+i*size*lineHeight,size,550,color));return ls.length*size*lineHeight}
function circle(ctx,x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
function rule(ctx,y,p){ctx.strokeStyle=p.line;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(84,y);ctx.lineTo(996,y);ctx.stroke()}
function orbit(ctx,p,angle,power=1){ctx.save();ctx.translate(540,970);for(let layer=0;layer<3;layer++){const r=270+layer*54,spin=angle*(layer%2?-1:.7)*(layer+1);ctx.save();ctx.rotate(spin);ctx.strokeStyle=layer===1?p.ink:p.accent;ctx.lineWidth=layer===0?4:2;ctx.globalAlpha=(.18+layer*.1)*power;for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(0,0,r,i*Math.PI*2/3,i*Math.PI*2/3+1.5);ctx.stroke()}ctx.restore()}for(let i=0;i<42;i++){const a=i*Math.PI*2/42+angle*.2;ctx.globalAlpha=i%7===0?.75:.2;ctx.strokeStyle=p.accent;ctx.lineWidth=i%7===0?4:2;ctx.beginPath();ctx.moveTo(Math.cos(a)*370,Math.sin(a)*370);ctx.lineTo(Math.cos(a)*(i%7===0?393:381),Math.sin(a)*(i%7===0?393:381));ctx.stroke()}for(let i=0;i<5;i++){const a=angle*(i%2?-.5:.7)+i*2.4;ctx.globalAlpha=.8;circle(ctx,Math.cos(a)*(306+i*15),Math.sin(a)*(306+i*15),i%2?5:8,p.accent)}ctx.restore()}
function confetti(ctx,p,progress){if(progress<=0||progress>=1)return;const fade=Math.pow(1-progress,1.2);for(let i=0;i<46;i++){const seed=Math.sin(i*78.233+1)*43758.5453,frac=seed-Math.floor(seed),angle=i*2.399963;const distance=(110+frac*420)*Math.pow(progress,.62),x=540+Math.cos(angle)*distance,y=895+Math.sin(angle)*distance*.7+260*progress*progress;ctx.save();ctx.globalAlpha=fade*(.45+frac*.55);ctx.translate(x,y);ctx.rotate(angle+progress*(frac*7-3));ctx.fillStyle=i%4===0?p.ink:p.accent;ctx.fillRect(-4,-8,i%3?8:5,i%3?15:6);ctx.restore()}}
function nameReel(ctx,p,config,scene){
const progress=clamp(scene.progress||0),landingRow=38,travel=landingRow*ease(progress),step=Math.floor(travel),fraction=travel-step;
const winner=config.winners?.[scene.index||0]||scene.finalUser;
const names=config.rolling?.length?config.rolling:['участник'];
ctx.save();ctx.beginPath();ctx.rect(130,760,820,440);ctx.clip();
for(let offset=-2;offset<=2;offset++){
const row=step+offset,displacement=(offset-fraction)*112,y=1000+displacement,alpha=Math.max(.06,1-Math.abs(displacement)/265);
// The winning row travels into the marker; its identity never changes in place.
const name=personLabel(row===landingRow&&winner?winner:names[((row+(scene.index||0)*19)%names.length+names.length)%names.length]);
ctx.globalAlpha=alpha;const fs=fit(ctx,name,760,Math.abs(displacement)<54?63:48,25);text(ctx,name,540,y,fs,550,Math.abs(displacement)<54?p.ink:p.muted,'center');
}
ctx.restore();ctx.strokeStyle=p.accent;ctx.lineWidth=4;for(const x of [112,968]){ctx.beginPath();ctx.moveTo(x+(x<540?28:-28),922);ctx.lineTo(x,922);ctx.lineTo(x,1035);ctx.lineTo(x+(x<540?28:-28),1035);ctx.stroke()}}
function draw(ctx,w,h,config,scene){const p=palettes[config.theme]||palettes.paper;ctx.save();ctx.scale(w/1080,h/1920);ctx.fillStyle=p.bg;ctx.fillRect(0,0,1080,1920);const phase=scene.phase||'intro',idx=scene.index||0,win=config.winners?.[idx];const title=config.title||'Время подарков';
text(ctx,config.demo?'ДЕМОНСТРАЦИЯ / ВЫМЫШЛЕННЫЕ УЧАСТНИКИ':config.partial?'РОЗЫГРЫШ ПО НЕПОЛНОЙ БАЗЕ':'РЕЗУЛЬТАТЫ РОЗЫГРЫША',84,240,24,500,p.muted);rule(ctx,277,p);text(ctx,config.organizer||'десятка / студия розыгрыша',84,328,28,500,p.ink);text(ctx,config.date||'',996,328,22,400,p.muted,'right');
if(phase==='intro'||phase==='idle'){
lines(ctx,title,84,515,900,110,3,p.ink,1.03);const time=scene.time||0;orbit(ctx,p,time*.8);const pulse=1+Math.sin(time*2.5)*.025;ctx.save();ctx.translate(540,970);ctx.scale(pulse,pulse);circle(ctx,0,0,177,p.accent);text(ctx,String(config.target||10),-3,62,175,600,p.bg,'center');ctx.restore();text(ctx,'СЕГОДНЯ ВЫБИРАЕМ ПОБЕДИТЕЛЕЙ',540,1456,29,500,p.ink,'center');rule(ctx,1538,p);text(ctx,phase==='idle'?'ЗАГРУЗИТЕ ФАЙЛ, ЧТОБЫ НАЧАТЬ':'ОДИН АВТОР — ОДНА ПОБЕДА.',540,1598,24,450,p.muted,'center');
}else if(phase==='spin'){
text(ctx,'СЛЕДУЮЩИЙ ПОБЕДИТЕЛЬ',84,475,26,500,p.muted);text(ctx,String(idx+1).padStart(2,'0'),996,558,115,550,p.accent,'right');const progress=clamp(scene.progress||0);orbit(ctx,p,1+ease(progress)*18);nameReel(ctx,p,config,scene);text(ctx,progress>.84?'ЕЩЁ МГНОВЕНИЕ…':'ПУСТЬ РЕШИТ СЛУЧАЙ.',540,1470,26,500,p.muted,'center');for(let i=0;i<3;i++){ctx.globalAlpha=.2+Math.max(0,Math.sin((scene.time||0)*5-i))*.8;circle(ctx,510+i*30,1545,5,p.accent)}ctx.globalAlpha=1;
 }else if(phase==='winner'&&win){
const progress=scene.progress===undefined?1:clamp(scene.progress),intro=ease(progress),lift=(1-intro)*32;
confetti(ctx,p,clamp((scene.time||0)/1.5));
text(ctx,`ПОБЕДИТЕЛЬ ${String(idx+1).padStart(2,'0')} / ${String(config.target||config.winners.length).padStart(2,'0')}`,84,458,30,450,p.muted);
text(ctx,String(idx+1).padStart(2,'0'),996,510,96,500,p.accent,'right');
ctx.save();ctx.globalAlpha=intro;ctx.translate(0,lift);
circle(ctx,540,642,78,p.accent);
text(ctx,(win.displayName||win.user).slice(0,1).toUpperCase(),540,667,72,500,p.bg,'center');
const label=win.displayName||personLabel(win),fs=fit(ctx,label,900,92,38);
text(ctx,label,540,828,fs,500,p.ink,'center');
if(win.displayName){const nick=win.platform==='telegram'&&!win.username?'Telegram'+(win.authorId?' · ID '+win.authorId:''):personLabel(win);text(ctx,nick,540,898,fit(ctx,nick,880,48,32),450,p.accent,'center');}
const cardTop=win.displayName?968:926,original=win.text||'Комментарий не указан';
const commentSize=original.length<65?54:44,lineHeight=commentSize*1.35;
ctx.font=`400 ${commentSize}px "Golos Text", sans-serif`;
const comment=wrap(ctx,original,800,5),truncated=comment.join(' ').length<original.replace(/\s+/g,' ').trim().length;
const cardHeight=184+comment.length*lineHeight+(truncated?42:0),cardBottom=cardTop+cardHeight;
ctx.fillStyle=p.tint;ctx.beginPath();ctx.roundRect(84,cardTop,912,cardHeight,32);ctx.fill();
text(ctx,'КОММЕНТАРИЙ ПОБЕДИТЕЛЯ',134,cardTop+62,27,450,p.muted);
comment.forEach((line,i)=>{ctx.fillStyle=p.ink;ctx.textAlign='left';ctx.font=`400 ${commentSize}px "Golos Text", sans-serif`;ctx.fillText(line,134,cardTop+146+i*lineHeight);});
if(truncated)text(ctx,'ПОЛНЫЙ ТЕКСТ СОХРАНЁН В EXCEL',134,cardBottom-36,23,450,p.muted);
const cheersY=Math.max(1330,cardBottom+108),cheersSize=cardBottom>1350?58:76;
text(ctx,'Поздравляем',540,cheersY,cheersSize,500,p.ink,'center');
text(ctx,'с победой!',540,cheersY+cheersSize*1.08,cheersSize,500,p.accent,'center');
ctx.restore();
}else if(phase==='outro'){
text(ctx,'Поздравляем',84,490,93,550,p.ink);text(ctx,'победителей.',84,592,93,550,p.accent);const offset=(scene.page||0)*10,entries=(config.winners||[]).slice(offset,offset+10);for(let i=0;i<entries.length;i++){const amount=scene.animate?ease(((scene.time||0)-i*.08)/.38):1,y=730+i*74+(1-amount)*26;ctx.save();ctx.globalAlpha=amount;text(ctx,String(offset+i+1).padStart(2,'0'),84,y,27,450,p.muted);const entry=entries[i],name=personLabel(entry);if(entry.displayName){text(ctx,entry.displayName,172,y-5,fit(ctx,entry.displayName,820,29,21),550,p.ink);text(ctx,name,172,y+24,fit(ctx,name,820,23,18),450,p.muted)}else text(ctx,name,172,y,fit(ctx,name,820,39,22),550,p.ink);ctx.restore()}rule(ctx,1538,p);text(ctx,'СПАСИБО ВСЕМ, КТО УЧАСТВОВАЛ',84,1598,24,450,p.muted);}
if(config.demo)text(ctx,'ДЕМО — НЕ НАСТОЯЩИЙ РОЗЫГРЫШ',84,1707,24,450,p.muted);ctx.restore();}
function duration(config,pace=3){return 2+(config.winners?.length||0)*pace+Math.max(1,Math.ceil((config.winners?.length||0)/10))*4}
function spinProgress(elapsed,duration){return clamp(elapsed/(duration-Math.min(.4,duration*.3)))}
function sceneAt(t,config,pace=3){if(t<2)return{phase:'intro',time:t};t-=2;const count=config.winners?.length||0,spin=Math.min(1.8,pace*.4);if(t<count*pace){const index=Math.floor(t/pace),local=t%pace;return local<spin?{phase:'spin',index,time:local,progress:spinProgress(local,spin),finalUser:config.winners[index].user}:{phase:'winner',index,time:local-spin,progress:clamp((local-spin)/.45)}}const page=Math.min(Math.max(0,Math.ceil(count/10)-1),Math.floor((t-count*pace)/4));return{phase:'outro',page,time:t-count*pace-page*4,animate:true}}
const api={draw,duration,sceneAt,spinProgress,palettes};root.ReelRenderer=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
