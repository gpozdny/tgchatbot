'use strict';
const {randomBytes}=require('node:crypto');

const help=[
  '/pack — активный набор и ссылка',
  '/pack create Название — создать набор, можно ответом на стикер',
  '/pack add 😄 — ответом на стикер, эмодзи необязателен',
  '/pack remove — ответом на стикер из выбранного набора',
  '/pack list — список, /pack select 2 — выбрать номер',
  '/pack auto on или /pack auto off — добавлять результаты /sticker в этом чате',
  'В личке наборы личные. В группе набор общий, управляют админы, добавлять могут все. /pack personal add и /pack personal auto on — для своего набора в группе.',
  'Стикеры из наборов можно пересылать, а набор устанавливать по ссылке.'
].join('\n');

function fail(message) { throw Object.assign(new Error('Sticker pack'),{userMessage:message}); }
function explain(error) {
  if (error.userMessage) return error.userMessage;
  const desc=error.response?.description || error.description || '';
  if (/PEER_ID_INVALID|USER_ID_INVALID|user not found/i.test(desc))
    return 'Владельцу набора нужно открыть личку с ботом и нажать /start. Затем повтори /pack add.';
  if (/STICKERS_TOO_MUCH|STICKERSET_FULL|STICKER_SET_FULL/i.test(desc))
    return 'Набор заполнен. Выбери другой через /pack select или создай новый.';
  if (/STICKERSET_INVALID|STICKER_SET_INVALID/i.test(desc))
    return 'Набор недоступен. Проверь его в Telegram или выбери другой через /pack select.';
  if (/EMOJI/i.test(desc)) return 'Не удалось сохранить эмодзи. Попробуй /pack add 😄.';
  if (/STICKER|FILE_ID|FILE_REFERENCE/i.test(desc)) return 'Telegram отклонил стикер. Попробуй свежий стикер из /sticker.';
  if (error.response?.parameters?.retry_after) return 'Попробуй через '+error.response.parameters.retry_after+' с.';
  return 'Не удалось обновить набор в Telegram. Проверь /pack и повтори позже.';
}

function input(sticker,emoji) {
  if (!sticker?.file_id || !sticker.file_unique_id || (sticker.type && sticker.type!=='regular'))
    fail('Ответь на обычный стикер. Можно сначала создать его через /sticker.');
  if (emoji && (!/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(emoji) ||
      [...new Intl.Segmenter().segment(emoji)].length!==1)) fail('Укажи один эмодзи, например /pack add 🔥.');
  return {sticker:sticker.file_id, format:sticker.is_video?'video':sticker.is_animated?'animated':'static',
    emoji_list:[emoji || sticker.emoji || '😄']};
}

function link(pack) { return 'https://t.me/addstickers/'+pack.name; }
function makePacks(state,persist,isAdmin) {
  // Serialize changes to one collection across chats, including simultaneous first additions.
  const pending=new Map();
  async function serial(key,work) {
    const job=(pending.get(key) || Promise.resolve()).catch(()=>{}).then(work);
    pending.set(key,job);
    try { return await job; }
    finally { if (pending.get(key)===job) pending.delete(key); }
  }
  function scope(ctx,personal) {
    const key=personal?'u'+ctx.from.id:'g'+ctx.chat.id;
    return {key,chat:String(ctx.chat.id),personal};
  }
  function active(box) {
    const pack=box?.packs[box.selected];
    if (!pack) fail('Сначала создай набор командой /pack create Название.');
    return pack;
  }
  async function add(ctx,pack,sticker,emoji) {
    const item=input(sticker,emoji);
    const call=(method,params)=>ctx.telegram.callApi(method,params);
    const base={user_id:pack.owner,name:pack.name};
    let first=!pack.ready;
    if (first) {
      try {
        await call('createNewStickerSet',{...base,title:pack.title,stickers:[item]});
      } catch (e) {
        // The first request may have completed before a connection loss.
        if (!/SHORT_NAME_OCCUPIED|STICKERSET_NAME_OCCUPIED/i.test(e.response?.description || '')) throw e;
        await call('addStickerToSet',{...base,sticker:item});
      }
      pack.ready=true;
      persist();
    } else {
      const set=await call('getStickerSet',{name:pack.name});
      if (set.stickers.some(s=>s.file_unique_id===sticker.file_unique_id)) return 'Стикер уже есть в наборе.';
      if (set.stickers.length>=120) fail('В наборе уже 120 стикеров. Выбери другой набор.');
      await call('addStickerToSet',{...base,sticker:item});
    }
    return first?'Набор создан, первый стикер добавлен.':'Стикер добавлен.';
  }
  async function remove(ctx,pack,sticker) {
    if (!pack.ready || !sticker?.file_unique_id) fail('Ответь на стикер из активного набора.');
    const {stickers}=await ctx.telegram.callApi('getStickerSet',{name:pack.name});
    const found=stickers.find(s=>s.file_unique_id===sticker.file_unique_id);
    if (!found) fail('В активном наборе нет этого стикера.');
    if (stickers.length===1) fail('Это последний стикер. Сначала добавь другой, чтобы сохранить набор.');
    await ctx.telegram.callApi('deleteStickerFromSet',{sticker:found.file_id});
  }
  async function command(ctx,arg) {
    const group=ctx.chat.type!=='private';
    const words=arg?arg.split(' '):[];
    const prefix=words[0]?.toLowerCase();
    if (prefix==='group' || prefix==='personal') words.shift();
    const personal=!group || prefix==='personal';
    const op=(words.shift() || '').toLowerCase();
    const value=words.join(' ');
    if (op==='help') return help;
    if (!group && prefix==='group') return 'Управляй общим набором в самой группе.';
    if (group && personal && !['add','auto'].includes(op))
      return 'Открой личку с ботом и отправь /pack для управления личными наборами.';
    const {key,chat}=scope(ctx,personal);
    if (!personal && ['create','select','remove','auto'].includes(op) && !(await isAdmin(ctx)))
      return 'Только администраторы управляют общим набором. Добавить стикер можно через /pack add.';
    return serial(key,async()=>{
      const box=state[key] || {packs:[],selected:0,auto:{}};
      const current=()=>box.packs[box.selected];
      const where=personal?'Личный':'Групповой';
      const status=()=>{
        const pack=current();
        if (!pack) return where+' набор пока не выбран.\n'+help;
        return where+' набор «'+pack.title+'»\n'+(pack.ready?link(pack):'Жду первый стикер. Ответь на него командой /pack add.')+
          '\nАвтодобавление в этом чате '+(box.auto[chat]?'включено':'выключено')+'. /pack help';
      };
      const msg=ctx.message.reply_to_message;
      if (['add','create'].includes(op) && msg?.has_protected_content) return 'Этот контент защищён от копирования.';
      if (!op) return status();
      if (op==='list') {
        if (!box.packs.length) return status();
        const page=Number(value || 1),size=10;
        if (!Number.isInteger(page) || page<1 || page>Math.ceil(box.packs.length/size)) return 'Укажи номер страницы, например /pack list 1.';
        const offset=(page-1)*size;
        return box.packs.slice(offset,offset+size).map((p,i)=>
          (offset+i===box.selected?'✅ ':'')+(offset+i+1)+'. '+p.title+'\n'+(p.ready?link(p):'Ждёт первый стикер')).join('\n')+
          '\n/pack select НОМЕР'+(offset+size<box.packs.length?'\nДальше /pack list '+(page+1):'');
      }
      if (op==='create') {
        if (!value || [...value].length>64) return 'Укажи название до 64 символов. Например /pack create Наши мемы';
        if (box.packs.some(p=>p.title.toLowerCase()===value.toLowerCase())) return 'Такой набор уже есть. Выбери его через /pack list и /pack select НОМЕР.';
        if (msg?.sticker) input(msg.sticker);
        const username=ctx.botInfo?.username;
        if (!username) fail('Не удалось определить имя бота. Попробуй позже.');
        const pack={title:value,name:'jp'+randomBytes(10).toString('hex')+'_by_'+username,owner:ctx.from.id,ready:false};
        box.selected=box.packs.push(pack)-1;
        state[key]=box;
        persist();
        if (msg?.sticker) await add(ctx,pack,msg.sticker);
        return status()+'\n/pack auto on — добавлять результаты /sticker. Набор доступен по ссылке.'+
          (personal?'':' Владельцем в Telegram будет создавший набор администратор.');
      }
      if (op==='select') {
        const n=Number(value);
        if (!Number.isInteger(n) || !box.packs[n-1]) return 'Выбери номер из /pack list, например /pack select 2.';
        box.selected=n-1;
        persist();
        return status();
      }
      if (op==='auto') {
        if (!/^(on|off)$/i.test(value)) return 'Используй /pack auto on или /pack auto off.';
        if (value.toLowerCase()==='on') {
          if (!current() && group && personal) return 'Сначала создай личный набор в личке с ботом через /pack create Название.';
          active(box);
          box.auto[chat]=true;
        } else delete box.auto[chat];
        persist();
        return where+' набор. Автодобавление '+(box.auto[chat]?'включено':'выключено')+
          ' в этом чате для '+(personal?'твоих':'всех')+' новых /sticker. Стикеры доступны по ссылке.';
      }
      if (op==='add') {
        if (!current() && group && personal) return 'Создай личный набор в личке с ботом через /pack create Название.';
        const pack=active(box);
        const result=await add(ctx,pack,msg?.sticker,value);
        return result+(personal && group?' Личный набор доступен в личке через /pack.':'\n'+link(pack));
      }
      if (op==='remove') {
        await remove(ctx,active(box),msg?.sticker);
        return 'Стикер удалён из активного набора.';
      }
      return help;
    });
  }
  async function automatic(ctx,sticker) {
    const notices=[];
    const group=ctx.chat.type!=='private';
    for (const personal of (group?[true,false]:[true])) {
      const {key,chat}=scope(ctx,personal);
      if (!state[key]?.auto[chat]) continue;
      try {
        await serial(key,async()=>{
          const box=state[key];
          if (!box.auto[chat]) return;
          const pack=active(box),first=!pack.ready;
          await add(ctx,pack,sticker);
          if (first) notices.push(personal && group?'Личный набор создан. Ссылка в личке через /pack.':'Набор создан! '+link(pack));
        });
      } catch(e) { notices.push((personal?'Личный':'Общий')+' набор. '+explain(e)); }
    }
    return notices.join('\n');
  }
  return {automatic,async handle(ctx,arg) {
    let result;
    try { result=await command(ctx,arg); }
    catch (e) { result=explain(e); }
    return ctx.reply(result,{link_preview_options:{is_disabled:true}});
  }};
}
module.exports={makePacks};
