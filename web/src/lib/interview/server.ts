import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

// The web server's own token for the student's AI interview (claim plar_server = 'interview'), made on the server by
// `server/plar-api.sh interview-key`. With it, and only with it, the server records an ID check result and reads the
// locked interview script. It never reaches the browser.

export const interviewServerReady = () => Boolean(process.env.INTERVIEW_SERVER_KEY);

export function serverClient() {
  const key = process.env.INTERVIEW_SERVER_KEY;
  if (!key) throw new Error("INTERVIEW_SERVER_KEY isn't set on this server");
  return createClient<Database>(supabaseUrl, supabasePublishableKey, {
    global: { headers: { Authorization: `Bearer ${key}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
