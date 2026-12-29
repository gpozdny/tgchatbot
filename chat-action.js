'use strict';

// One refresh loop per chat/topic. A voice render takes priority over typing.
const active = new Map();
async function withAction(ctx, action, work) {
  if (!ctx.chat || typeof ctx.sendChatAction !== 'function') return work();
  const thread = ctx.message?.is_topic_message ? ctx.message.message_thread_id : undefined;
  const key = ctx.chat.id + ':' + (thread ?? '');
  let entry = active.get(key);
  if (!entry) {
    entry = {tasks:new Set(), pending:false};
    active.set(key,entry);
  }
  const task = {action};
  entry.tasks.add(task);
  const current = () => [...entry.tasks].some(t=>t.action==='record_voice') ? 'record_voice' : 'typing';
  async function refresh() {
    if (entry.pending || !entry.tasks.size) return;
    entry.pending = true;
    const sent = entry.sent = current();
    try {
      await ctx.sendChatAction(sent,thread == null ? {} : {message_thread_id:thread});
    } catch {
      // Status updates are optional. Never block delivery or retry a rate limit.
      clearInterval(entry.timer);
    } finally {
      entry.pending = false;
      if (entry.tasks.size && current()!==sent) void refresh();
    }
  }
  if (entry.tasks.size===1) {
    entry.timer = setInterval(refresh,4000);
    entry.timer.unref?.();
    void refresh();
  } else if (current()!==entry.sent) void refresh();
  try { return await work(); }
  finally {
    entry.tasks.delete(task);
    if (!entry.tasks.size) {
      clearInterval(entry.timer);
      active.delete(key);
    } else if (current()!==entry.sent) void refresh();
  }
}
module.exports={withAction};
