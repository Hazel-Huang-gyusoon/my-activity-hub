export const SUPABASE_URL = 'https://zemaxzbnwnbkaaxwuikj.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_2_RJUsP5IZ0vcDMqDDKGWQ_mPWfmjQs';

export function assertSupabaseConfigured() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('缺少 Supabase 配置，请检查 supabase-config.js');
  }
}