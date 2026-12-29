const test=require('node:test');
const assert=require('node:assert/strict');
const {observe,installSocial,mood,voiceChance,claim}=require('./social');
const studio=require('./studio');
const {execFileSync}=require('node:child_process');
const {ffmpegPath}=require('./video-frames');
test('preferences, consent, mood decay, contradiction and chat privacy',()=>{
  const r={}, p={};
  observe(r,p,'Я люблю кофе',1,100000);
  assert.equal(p.facts,undefined);
  Object.assign(p,{memory:true,detect:true,roast:true});
  observe(r,p,'Я люблю кофе',2,100001);
  assert.equal(observe(r,p,'Я не люблю кофе',3,100002).id,2);
  assert.equal(claim('Я люблю кофе?'),undefined);
  assert.equal(p.samples.length,2);
  assert.equal(p.facts.length,2);
  for(let i=0;i<12;i++)observe(r,p,'Спасибо!',4+i,100004+i);
  assert.equal(mood(r,100020).name,'радостное');
  assert.equal(mood(r,100020+86400000).name,'спокойное');
  assert.equal(voiceChance('always'),100);
  assert.equal(voiceChance('101'),null);
});
test('settings, opt-out, scheduled news and per-chat voice policy',async()=>{
  const commands={}, state={}, sent=[];
  const bot={command:(k,f)=>commands[k]=f,telegram:{sendMessage:async(...a)=>sent.push(a)}};
  let admin=false;
  const now=Date.parse('2026-01-03T18:00:00Z');
  const app=installSocial({bot,state,dirty(){},flush(){},args:ctx=>ctx.arg,isAdmin:async()=>admin,
    feed:new Map([[-10,['a','b','c'].map(text=>({text,at:now,name:'n'}))]]),
    cooldown:()=>0,persona:()=> 'default',ask:async()=> 'daily',studio:{voice:async()=>Buffer.from('voice')}});
  const ctx={chat:{type:'supergroup',id:-10},message:{message_id:7,text:'Я люблю кофе'},from:{id:5,username:'abc'},
    reply:async t=>t,replyWithVoice:async()=> 'audio'};
  const run=(cmd,arg='')=>commands[cmd]({...ctx,arg});
  await run('memory','on');await run('detect','on');await run('roast','on');
  app.track(ctx);
  assert.match(app.context(ctx),/кофе/);
  assert.doesNotMatch(app.context({...ctx,chat:{id:-11}}),/кофе/);
  assert.doesNotMatch(app.context({...ctx,from:{id:6}}),/кофе/);
  await run('memory','off');await run('detect','off');await run('roast','off');
  assert.doesNotMatch(app.context(ctx),/кофе/);
  assert.match(await run('roast'),/согласие/);
  await run('voice','always');
  assert.equal(await app.reply(ctx,'text'),'text');
  admin=true;
  await run('voice','always');
  assert.equal(await app.reply(ctx,'text'),'audio');
  await run('news','on');await app.publish(now);await app.publish(now+60000);
  assert.equal(sent.length,1);
});
test('actual Russian voice, quote PNG, WebP and dubbed MP4',async t=>{
  const axios=require('axios');
  const run=(args,input)=>execFileSync(ffmpegPath(),['-loglevel','error',...args],{input,timeout:15000});
  const clip=run(['-f','lavfi','-i','color=blue:s=180x180:r=10:d=3','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  const ctx={telegram:{getFileLink:async()=>'https://telegram.invalid/media'}};
  t.mock.method(axios,'get',async()=>({data:clip}));
  const voice=await studio.voice('Привет, как твои дела?','detective');
  assert.equal(voice.toString('ascii',0,4),'OggS');
  assert.ok(voice.length>1000);
  const png=await studio.quote(ctx,{date:1700000000},'Антон','Однажды в чате <тест> & друзья');
  assert.equal(png.toString('ascii',1,4),'PNG');
  const sticker=await studio.sticker(ctx,{duration:3},true);
  assert.equal(sticker.toString('ascii',8,12),'WEBP');
  const dubbed=await studio.dub(ctx,{duration:3},'anime',async()=> 'Всем привет!');
  const audio=run(['-i','pipe:0','-map','0:a:0','-f','s16le','pipe:1'],dubbed);
  assert.ok(audio.some(x=>x!==0));
});
