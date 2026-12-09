/**
 * 面试代理配置
 * ---------------------------------------------------------------
 * 这里只放代理地址，不放任何 API Key。
 * DeepSeek 的 Key 存在代理服务端，浏览器永远拿不到。
 *
 * 三种接法，按需选一种填进来：
 *
 * ① 本地调试（推荐先用这个）
 *    留空即可。interview.js 在 localhost / 127.0.0.1 下会自动指向
 *    http://127.0.0.1:8787，配合 python local_proxy.py 使用。
 *
 * ② Supabase Edge Function（推荐上线用，无需本地进程）
 *    'https://<project-ref>.supabase.co/functions/v1/hr-interview'
 *
 * ③ Cloudflare Worker（国内可能连不上）
 *    'https://hr-interview-proxy.<子域>.workers.dev'
 *
 * 注意：改完要重新跑 python src/build.py 才会复制到 output/。
 */

export const INTERVIEW_PROXY_URL = 'https://zemaxzbnwnbkaaxwuikj.supabase.co/functions/v1/hr-interview';

/** 是否显式配置了代理（留空时本地会自动回退到 127.0.0.1:8787） */
export const INTERVIEW_PROXY_READY = Boolean(INTERVIEW_PROXY_URL);
