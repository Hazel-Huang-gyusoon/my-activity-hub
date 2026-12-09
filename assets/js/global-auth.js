/**
 * 全局登录态
 * ---------------------------------------------------------------
 * 每个页面都会加载。职责：
 *   1. 恢复已有会话（localStorage）
 *   2. 渲染导航栏的登录按钮 / 头像
 *   3. 处理 OAuth 回跳：任何页面带 ?code= 都能完成登录
 *
 * 依赖 js/supabase-client.js（同目录，相对导入不受 base_path 影响）
 */

import { supabase } from './supabase-client.js';

const slot = document.getElementById('auth-slot');

// 页面加载时先把 URL 记下来，后面清理 ?code= 要用
const pageUrl = new URL(window.location.href);
const hasOAuthCode = pageUrl.searchParams.has('code');
const oauthError = pageUrl.searchParams.get('error');

/** 当前页面的干净地址（去掉查询串），用作 OAuth 的 redirectTo */
function currentPageUrl() {
  return pageUrl.origin + pageUrl.pathname;
}

/** 登录完成后把 ?code= 从地址栏抹掉，避免刷新时重复兑换 code 报错 */
function cleanCallbackUrl() {
  if (!hasOAuthCode) return;
  window.history.replaceState({}, document.title, pageUrl.origin + pageUrl.pathname);
}

function renderSignedOut() {
  slot.textContent = '';
  // 不要在这一键发起 GitHub OAuth——先去登录页，让用户自己选方式。
  // 国内直连 github.com / accounts.google.com 经常失败。
  const a = document.createElement('a');
  a.className = 'btn btn-outline btn-sm';
  a.textContent = '登录';
  a.href = slot.dataset.loginUrl || 'login.html';
  slot.appendChild(a);
}

function renderSignedIn(user) {
  slot.textContent = '';

  const wrap = document.createElement('div');
  wrap.className = 'auth-user';

  const avatarUrl = user.user_metadata?.avatar_url;
  if (avatarUrl) {
    const img = document.createElement('img');
    img.className = 'auth-avatar';
    img.src = avatarUrl;
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    wrap.appendChild(img);
  }

  const name = document.createElement('span');
  name.className = 'auth-name';
  name.textContent =
    user.user_metadata?.user_name ||
    user.user_metadata?.preferred_username ||
    user.email ||
    '已登录';
  wrap.appendChild(name);

  const out = document.createElement('button');
  out.type = 'button';
  out.className = 'btn btn-outline btn-sm';
  out.textContent = '退出';
  out.addEventListener('click', signOut);
  wrap.appendChild(out);

  slot.appendChild(wrap);
}

function render(session) {
  if (!slot) return;
  if (session?.user) renderSignedIn(session.user);
  else renderSignedOut();
}

async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) console.error('[auth] 退出失败', error);
}

async function init() {
  if (!slot) return;

  if (oauthError) {
    console.warn(
      '[auth] OAuth 回调返回错误：',
      oauthError,
      pageUrl.searchParams.get('error_description')
    );
  }

  // getSession() 会先完成 PKCE 的 code 兑换，再返回结果
  const { data, error } = await supabase.auth.getSession();
  if (error) console.error('[auth] getSession 失败', error);

  render(data?.session ?? null);
  if (data?.session) cleanCallbackUrl();

  // 兜底：兑换在初始化之后才完成时，这里还能再渲染一次并清理地址
  supabase.auth.onAuthStateChange((_event, session) => {
    render(session);
    if (session) cleanCallbackUrl();
  });
}

init().catch((e) => console.error('[auth] 初始化异常', e));