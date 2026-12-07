/**
 * Supabase 客户端单例
 * ---------------------------------------------------------------
 * 从 CDN 以 ES Module 方式引入 supabase-js（本项目是纯静态构建，
 * 不接打包工具，所以不装 npm 包）。
 *
 * 版本刻意写死 2.120.0，不用 @2 浮动版本：
 * 静态站点没有锁文件兜底，浮版本会让线上某天突然换实现。
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  assertSupabaseConfigured,
} from './supabase-config.js';

assertSupabaseConfigured();

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // 会话写进 localStorage —— 这是"免重复登录"的基础
    persistSession: true,
    // access token 过期前自动用 refresh token 续期
    autoRefreshToken: true,
    // GitHub OAuth 回跳时，从 URL 里取 access_token
    detectSessionInUrl: true,
    // 用 PKCE 流程，避免 token 出现在 URL 片段里被第三方脚本读到
    flowType: 'pkce',
  },
});
