/**
 * HR 面试模拟
 * ---------------------------------------------------------------
 * 前端只和 Cloudflare Worker 通信，Worker 再转发 DeepSeek。
 * 浏览器里没有任何 API Key；System Prompt 也在 Worker 里。
 */

import { supabase } from './supabase-client.js';
import { INTERVIEW_PROXY_URL } from './interview-config.js';
import { SUPABASE_ANON_KEY } from './supabase-config.js';

const $ = (id) => document.getElementById(id);

// 本地开发时自动指向 local_proxy.py，无需改 interview-config.js
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const LOCAL_PROXY = 'http://127.0.0.1:8787';
const IS_LOCAL = LOCAL_HOSTS.includes(window.location.hostname);
const PROXY_URL = INTERVIEW_PROXY_URL || (IS_LOCAL ? LOCAL_PROXY : '');

const gate = $('iv-gate');
const needLogin = $('iv-need-login');
const startPanel = $('iv-start-panel');
const gateHint = $('iv-gate-hint');
const chat = $('iv-chat');
const composer = $('iv-composer');
const input = $('iv-input');
const sendBtn = $('iv-send');
const progress = $('iv-progress');
const report = $('iv-report');
const creditsEl = $('iv-credits');
const buyEl = $('iv-buy');

const MAX_TURNS = 8;

let language = 'zh';
let messages = [];
let busy = false;
let ended = false;

/* ---------------- 渲染 ---------------- */

function addBubble(role, text) {
  const row = document.createElement('div');
  row.className = 'iv-msg iv-' + role;
  const bubble = document.createElement('div');
  bubble.className = 'iv-bubble';
  bubble.textContent = text;
  row.appendChild(bubble);
  chat.appendChild(row);
  chat.scrollTop = chat.scrollHeight;
  return { row, bubble };
}

function addTyping() {
  const { row, bubble } = addBubble('assistant', '正在输入…');
  bubble.classList.add('iv-typing');
  return () => row.remove();
}

function setBusy(v) {
  busy = v;
  sendBtn.disabled = v || ended;
  input.disabled = v || ended;
}

function updateProgress() {
  const asked = messages.filter((m) => m.role === 'user').length;
  progress.textContent = ended ? '' : `第 ${asked} / ${MAX_TURNS} 轮`;
}

/* ---------------- 与 Worker 通信 ---------------- */

async function callProxy() {
  if (!PROXY_URL) {
    throw new Error(`没有可用的代理地址（当前是 ${window.location.hostname}）。本地请先运行 python local_proxy.py；线上请在 assets/js/interview-config.js 填入函数地址。`);
  }
  // Supabase Edge Function 默认要求 Authorization 头（缺失会返回 401）。
  // 已登录时用用户的 access_token，未登录时退回 anon key。本地代理会忽略这个头。
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token || SUPABASE_ANON_KEY;

  const res = await fetch(PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ language, messages }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`代理返回 ${res.status}：${text.slice(0, 300)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`代理返回的不是 JSON：${text.slice(0, 200)}`);
  }
  if (!data.reply) throw new Error('代理返回内容为空');
  return data.reply;
}

/* ---------------- 评分解析 ---------------- */

const END_MARK = { zh: '【评分】', en: '[Evaluation]' };

function isEnded(text) {
  return text.includes(END_MARK.zh) || text.includes(END_MARK.en);
}

function parseFeedback(text) {
  const labels = language === 'en'
    ? { technical: 'Technical depth', logic: 'Logical thinking', communication: 'Communication', overall: 'Overall' }
    : { technical: '专业深度', logic: '逻辑思维', communication: '表达沟通', overall: '综合表现' };

  const feedback = { scores: {}, comments: {}, suggestions: [], raw: text };

  for (const [key, label] of Object.entries(labels)) {
    const re = new RegExp(`${label}\\s*[:：]\\s*(\\d{1,2})\\s*\\/\\s*10\\s*[—\\-–:：]*\\s*([^\\n]*)`);
    const m = text.match(re);
    if (m) {
      feedback.scores[key] = Number(m[1]);
      feedback.comments[key] = (m[2] || '').trim();
    }
  }

  const marker = language === 'en' ? '[Suggestions]' : '【建议】';
  const idx = text.indexOf(marker);
  if (idx >= 0) {
    feedback.suggestions = text
      .slice(idx + marker.length)
      .split('\n')
      .map((s) => s.replace(/^[-*•\d.、\s]+/, '').trim())
      .filter(Boolean);
  }

  return feedback;
}

/* ---------------- 报告渲染 ---------------- */

function renderReport(feedback) {
  const labels = language === 'en'
    ? { technical: 'Technical depth', logic: 'Logical thinking', communication: 'Communication', overall: 'Overall' }
    : { technical: '专业深度', logic: '逻辑思维', communication: '表达沟通', overall: '综合表现' };

  report.hidden = false;
  report.textContent = '';

  const h2 = document.createElement('h2');
  h2.className = 'section-title';
  h2.textContent = language === 'en' ? 'Evaluation' : '面试评分';
  report.appendChild(h2);

  const grid = document.createElement('div');
  grid.className = 'iv-score-grid';
  for (const [key, label] of Object.entries(labels)) {
    const score = feedback.scores[key];
    const card = document.createElement('div');
    card.className = 'iv-score';

    const num = document.createElement('div');
    num.className = 'iv-score-num';
    num.textContent = score == null ? '—' : String(score);
    if (score != null) {
      const unit = document.createElement('span');
      unit.textContent = '/10';
      num.appendChild(unit);
    }
    card.appendChild(num);

    const name = document.createElement('span');
    name.className = 'iv-score-label';
    name.textContent = label;
    card.appendChild(name);

    if (feedback.comments[key]) {
      const c = document.createElement('p');
      c.className = 'iv-score-comment';
      c.textContent = feedback.comments[key];
      card.appendChild(c);
    }
    grid.appendChild(card);
  }
  report.appendChild(grid);

  if (feedback.suggestions.length) {
    const box = document.createElement('div');
    box.className = 'iv-suggestions';
    const h3 = document.createElement('h3');
    h3.textContent = language === 'en' ? 'Suggestions' : '改进建议';
    box.appendChild(h3);
    const ul = document.createElement('ul');
    feedback.suggestions.forEach((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      ul.appendChild(li);
    });
    box.appendChild(ul);
    report.appendChild(box);
  }

  const actions = document.createElement('div');
  actions.className = 'iv-actions';
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'btn btn-outline';
  again.textContent = language === 'en' ? 'Start over' : '再来一次';
  again.addEventListener('click', () => window.location.reload());
  actions.appendChild(again);
  report.appendChild(actions);

  const saveState = document.createElement('p');
  saveState.className = 'iv-save-state';
  saveState.id = 'iv-save-state';
  saveState.textContent = language === 'en' ? 'Saving…' : '正在保存记录…';
  report.appendChild(saveState);

  report.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------------- 入库 ---------------- */

async function saveRecord(feedback) {
  const state = $('iv-save-state');
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) {
    if (state) state.textContent = language === 'en'
      ? 'Not saved: you are signed out.'
      : '未保存：当前未登录。';
    return;
  }

  const { error } = await supabase.from('interview_records').insert({
    user_id: user.id,
    language,
    transcript: messages,
    feedback,
  });

  if (state) {
    state.textContent = error
      ? (language === 'en' ? 'Save failed: ' + error.message : '保存失败：' + error.message)
      : (language === 'en' ? 'Saved to your account.' : '已保存到你的账号。');
  }
  if (error) console.error('[interview] 保存失败', error);
}

/* ---------------- 面试次数 ---------------- */

let credits = null;

function renderCredits() {
  if (!creditsEl) return;
  if (credits === null) {
    creditsEl.textContent = '';
    creditsEl.hidden = true;
    return;
  }
  // -1 = 管理员，不限次数
  if (credits < 0) {
    creditsEl.hidden = false;
    creditsEl.textContent = '管理员账号 · 不限次数';
    creditsEl.classList.remove('iv-credits-empty');
    if (buyEl) buyEl.hidden = true;
    const startBtn = $('iv-start');
    if (startBtn) startBtn.disabled = false;
    return;
  }

  creditsEl.hidden = false;
  creditsEl.textContent = credits > 0
    ? `剩余面试次数：${credits} 次（每次面试消耗 1 次）`
    : '剩余面试次数：0 次';
  creditsEl.classList.toggle('iv-credits-empty', credits <= 0);

  if (buyEl) buyEl.hidden = credits > 0;
  const startBtn = $('iv-start');
  if (startBtn) startBtn.disabled = credits <= 0;
}

async function loadCredits() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  const { data, error } = await supabase
    .from('entitlements')
    .select('interview_credits')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (error) {
    console.error('[interview] 读取次数失败', error);
    return;
  }
  credits = data ? data.interview_credits : 0;
  renderCredits();
}

/** 扣 1 次；成功返回剩余次数，失败抛错 */
async function consumeCredit() {
  const { data, error } = await supabase.rpc('consume_interview_credit');
  if (error) {
    if (String(error.message).includes('NO_CREDITS')) {
      throw new Error('NO_CREDITS');
    }
    throw error;
  }
  credits = data;
  renderCredits();
  return data;
}

/* ---------------- 主流程 ---------------- */

async function send(text) {
  const content = text.trim();
  if (!content || busy || ended) return;

  addBubble('user', content);
  messages.push({ role: 'user', content });
  input.value = '';
  setBusy(true);
  updateProgress();

  const removeTyping = addTyping();

  try {
    const reply = await callProxy();
    removeTyping();
    addBubble('assistant', reply);
    messages.push({ role: 'assistant', content: reply });

    if (isEnded(reply)) {
      ended = true;
      setBusy(false);
      sendBtn.disabled = true;
      input.disabled = true;
      progress.textContent = '';
      const feedback = parseFeedback(reply);
      renderReport(feedback);
      await saveRecord(feedback);
      return;
    }
  } catch (err) {
    removeTyping();
    const msg = err instanceof Error ? err.message : String(err);
    addBubble('assistant', `⚠️ ${msg}`);
    console.error('[interview]', err);
  } finally {
    setBusy(busy && false);
    if (!ended) setBusy(false);
  }
}

async function startInterview() {
  gateHint.textContent = '';

  // 先扣次数，再调模型——避免扣费失败但已经消耗了 API 额度
  try {
    await consumeCredit();
  } catch (err) {
    if (String(err.message).includes('NO_CREDITS')) {
      if (buyEl) buyEl.hidden = false;
      gateHint.textContent = '面试次数已用完，请先开通。';
    } else {
      gateHint.textContent = '扣减次数失败：' + (err?.message || err);
      console.error('[interview] 扣减失败', err);
    }
    return;
  }

  const picked = document.querySelector('input[name="iv-lang"]:checked');
  language = picked ? picked.value : 'zh';
  messages = [{
    role: 'user',
    content: language === 'en' ? 'Hello, I am ready. Please begin.' : '你好，我准备好了，请开始。',
  }];

  gate.hidden = true;
  chat.hidden = false;
  composer.hidden = false;
  updateProgress();

  setBusy(true);
  const removeTyping = addTyping();
  try {
    const reply = await callProxy();
    removeTyping();
    addBubble('assistant', reply);
    messages.push({ role: 'assistant', content: reply });
  } catch (err) {
    removeTyping();
    const msg = err instanceof Error ? err.message : String(err);
    addBubble('assistant', `⚠️ ${msg}`);
    gateHint.textContent = msg;
  } finally {
    setBusy(false);
    input.focus();
  }
}

/* ---------------- 初始化 ---------------- */

async function init() {
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) {
    needLogin.hidden = false;
    startPanel.hidden = true;
    return;
  }
  needLogin.hidden = true;
  startPanel.hidden = false;

  if (!PROXY_URL) {
    gateHint.textContent = `未检测到代理地址。本地请先运行 python local_proxy.py（默认 127.0.0.1:8787）`;
  }

  await loadCredits();
  $('iv-start').addEventListener('click', startInterview);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      send(input.value);
    }
  });
  sendBtn.addEventListener('click', () => send(input.value));
}

init().catch((err) => {
  console.error('[interview] 初始化失败', err);
  const hint = $('iv-gate-hint');
  if (hint) hint.textContent = '初始化失败：' + (err?.message || err);
});
