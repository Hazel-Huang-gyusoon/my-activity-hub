/**
 * 登录页逻辑
 * 支持三种方式：GitHub OAuth、Google OAuth、邮箱验证码（OTP）
 * 依赖：js/supabase-client.js（复用同一个客户端单例，会话共享）
 */

import { supabase } from './supabase-client.js';

const $ = (id) => document.getElementById(id);

const loginPanel = $('login-panel');
const userPanel = $('user-panel');
const statusEl = $('login-status');
const errorEl = $('login-error');

let pendingEmail = '';

function setStatus(text) {
  if (statusEl) statusEl.textContent = text || '';
}

function showError(err) {
  if (!errorEl) return;
  const msg = err instanceof Error ? err.message : String(err);
  errorEl.hidden = false;
  errorEl.textContent = msg;
}

function clearError() {
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = '';
  }
}

function redirectTo() {
  // 必须精确等于当前页面地址，且要出现在 Supabase 的 Redirect URLs 里
  return window.location.origin + window.location.pathname;
}

/** 根据会话渲染界面 */
function render(session) {
  const user = session?.user;
  if (user) {
    loginPanel.hidden = true;
    userPanel.hidden = false;
    $('user-name').textContent =
      user.user_metadata?.user_name ||
      user.user_metadata?.preferred_username ||
      user.user_metadata?.full_name ||
      user.email ||
      '已登录用户';
    $('user-email').textContent = user.email || '';
    const avatar = $('user-avatar');
    const url = user.user_metadata?.avatar_url || user.user_metadata?.picture;
    if (url) {
      avatar.src = url;
      avatar.hidden = false;
    }
    setStatus('');
  } else {
    loginPanel.hidden = false;
    userPanel.hidden = true;
    setStatus('尚未登录');
  }
}

/* ---------------- OAuth ---------------- */

async function signInWithGithub() {
  clearError();
  $('github-login').disabled = true;
  setStatus('正在跳转 GitHub…');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: { redirectTo: redirectTo(), scopes: 'read:user user:email' },
  });
  if (error) {
    $('github-login').disabled = false;
    setStatus('');
    showError(error);
  }
}

async function signInWithGoogle() {
  clearError();
  $('google-login').disabled = true;
  setStatus('正在跳转 Google…');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo(), scopes: 'email profile' },
  });
  if (error) {
    $('google-login').disabled = false;
    setStatus('');
    showError(error);
  }
}

/* ---------------- 邮箱验证码 ---------------- */

async function sendOtp() {
  const email = ($('email-input')?.value || '').trim();
  if (!email || !email.includes('@')) {
    showError('请输入有效的邮箱地址');
    return;
  }
  clearError();
  const btn = $('email-send');
  btn.disabled = true;
  setStatus('正在发送验证码…');

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      // 邮件里的链接点回来时落到登录页，而不是站点首页
      emailRedirectTo: redirectTo(),
    },
  });

  btn.disabled = false;

  if (error) {
    setStatus('');
    showError(error);
    return;
  }

  pendingEmail = email;
  $('email-step-1').hidden = true;
  $('email-step-2').hidden = false;
  setStatus(`已发送到 ${email}：点邮件里的链接即可登录；若邮件里有 6 位数字，也可填在下方。`);
  $('otp-input')?.focus();
}

async function verifyOtp() {
  const token = ($('otp-input')?.value || '').trim();
  if (token.length < 4) {
    showError('请输入验证码');
    return;
  }
  clearError();
  const btn = $('email-verify');
  btn.disabled = true;
  setStatus('正在验证…');

  const { error } = await supabase.auth.verifyOtp({
    email: pendingEmail,
    token,
    type: 'email',
  });

  btn.disabled = false;

  if (error) {
    setStatus('');
    showError(error);
    return;
  }
  // 成功后 onAuthStateChange 会自动切到已登录界面
  setStatus('登录成功');
}

function backToEmail() {
  $('email-step-2').hidden = true;
  $('email-step-1').hidden = false;
  $('otp-input').value = '';
  clearError();
  setStatus('');
}

/* ---------------- 手机号验证码 ---------------- */

let pendingPhone = '';

/** 把国家码 + 号码拼成 E.164（Supabase 要求 +8613800138000 这种格式） */
function composePhone() {
  const cc = ($('phone-cc')?.value || '+86').trim().replace(/[^\d+]/g, '');
  const num = ($('phone-number')?.value || '').trim().replace(/[^\d]/g, '');
  if (!num) return '';
  return cc + num;
}

async function sendPhoneOtp() {
  const phone = composePhone();
  if (phone.length < 8) {
    showError('请输入有效的手机号（含国家码）');
    return;
  }
  clearError();
  const btn = $('phone-send');
  btn.disabled = true;
  setStatus('正在发送短信验证码…');

  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: true },
  });

  btn.disabled = false;

  if (error) {
    setStatus('');
    showError(error);
    return;
  }

  pendingPhone = phone;
  $('phone-step-1').hidden = true;
  $('phone-step-2').hidden = false;
  setStatus(`验证码已发送到 ${phone}`);
  $('phone-code')?.focus();
}

async function verifyPhoneOtp() {
  const token = ($('phone-code')?.value || '').trim();
  if (token.length < 4) {
    showError('请输入验证码');
    return;
  }
  clearError();
  const btn = $('phone-verify');
  btn.disabled = true;
  setStatus('正在验证…');

  const { error } = await supabase.auth.verifyOtp({
    phone: pendingPhone,
    token,
    type: 'sms',
  });

  btn.disabled = false;

  if (error) {
    setStatus('');
    showError(error);
    return;
  }
  setStatus('登录成功');
}

function backToPhone() {
  $('phone-step-2').hidden = true;
  $('phone-step-1').hidden = false;
  $('phone-code').value = '';
  clearError();
  setStatus('');
}

/* ---------------- 退出 ---------------- */

async function signOut() {
  clearError();
  const { error } = await supabase.auth.signOut();
  if (error) showError(error);
}

/* ---------------- 初始化 ---------------- */

async function init() {
  $('github-login')?.addEventListener('click', signInWithGithub);
  $('google-login')?.addEventListener('click', signInWithGoogle);
  $('email-send')?.addEventListener('click', sendOtp);
  $('email-verify')?.addEventListener('click', verifyOtp);
  $('email-back')?.addEventListener('click', backToEmail);
  $('phone-send')?.addEventListener('click', sendPhoneOtp);
  $('phone-verify')?.addEventListener('click', verifyPhoneOtp);
  $('phone-back')?.addEventListener('click', backToPhone);
  $('github-logout')?.addEventListener('click', signOut);

  // 邮箱框里按回车直接发送
  $('email-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendOtp(); }
  });
  // 验证码框里按回车直接验证
  $('otp-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); verifyOtp(); }
  });
  $('phone-number')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendPhoneOtp(); }
  });
  $('phone-code')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); verifyPhoneOtp(); }
  });

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    showError(error);
  } else {
    render(data.session);
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    render(session);
  });
}

init().catch(showError);
