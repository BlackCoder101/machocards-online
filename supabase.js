import { createClient } from '@supabase/supabase-js';

// These two values are public by design (they end up in the browser anyway).
// Your data is protected by the Row Level Security rules in supabase/schema.sql.
// You can override them with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY in .env or on Vercel.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://rlfwnmzbvkjjzpikoboy.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_o1ve_kK7syjtp-tMAMgz9Q_oWcu_onV';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true },
  realtime: { params: { eventsPerSecond: 20 } },
});
