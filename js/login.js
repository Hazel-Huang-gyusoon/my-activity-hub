/**
 * 登录页逻辑
 * 依赖：js/supabase-client.js（复用同一个客户端单例，保证会话共享）
 */

import { supabase } from './supabase-client.js';

const $ = (id) => document.getElementById(id);

const loginPanel = $('login-panel');
const userPanel = $('user-panel');
const loginBtn = $('github-login');
const logoutBtn = $('github-logout');
const statusEl = $('login-status');
const errorEl = $('login-error');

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

/** 根据会话渲染界面 */
function render(session) {
  const user = session?.user;
  if (user) {
    loginPanel.hidden = true;
    userPanel.hidden = false;
    $('user-name').textContent =
      user.user_metadata?.user_name ||
      user.user_metadata?.preferred_username ||
      user.email ||
      '已登录用户';
    $('user-email').textContent = user.email || '';
    const avatar = $('user-avatar');
    const url = user.user_metadata?.avatar_url;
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

/** 点击登录：跳转 GitHub 授权页 */
async function signIn() {
  console.log("👉 按钮被成功点击了！");
  clearError();
  loginBtn.disabled = true;
  setStatus('正在跳转 GitHub…');

  // redirectTo 必须精确等于当前页面地址，
  // 且该地址要出现在 Supabase → Authentication → URL Configuration 的
  // Redirect URLs 列表里，否则 Supabase 会拒绝回跳。
  const redirectTo = window.location.origin + window.location.pathname;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo,
      // 只申请基础身份，不申请仓库权限，避免授权页出现吓人的 scope
      scopes: 'read:user user:email',
    },
  });

  if (error) {
    loginBtn.disabled = false;
    setStatus('');
    showError(error);
  }
  // 成功时浏览器会发生跳转，这里不需要再做什么
}

async function signOut() {
  clearError();
  const { error } = await supabase.auth.signOut();
  if (error) showError(error);
}

async function init() {
  loginBtn?.addEventListener('click', signIn);
  logoutBtn?.addEventListener('click', signOut);

  // 1) 恢复已有会话（这就是"免重复登录"）
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    showError(error);
  } else {
    render(data.session);
  }

  // 2) 监听后续变化：OAuth 回跳完成、token 刷新、退出登录
  supabase.auth.onAuthStateChange((_event, session) => {
    render(session);
  });
}

init().catch(showError);