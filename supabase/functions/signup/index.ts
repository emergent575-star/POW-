// Makes an account that works straight away, with no email to confirm.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const head = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, apikey, authorization, x-client-info", "content-type": "application/json" };
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: head });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: head });
  if (req.method !== "POST") return say(405, { code: "bad_request" });
  const { email, password } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return say(400, { code: "email_address_invalid" });
  if (typeof password !== "string" || password.length < 8 || password.length > 72) return say(400, { code: "weak_password" });
  // the address is only kept as a hash, for an hour, to limit how many accounts one person can make
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("scoop:" + ip)));
  const who = Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
  const gate = await db.rpc("signup_allowed", { who });
  if (gate.error) { console.error(gate.error.message); return say(500, { code: "unavailable" }); }
  if (!gate.data) return say(429, { code: "slow_down" });
  const { error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) return say(error.status ?? 400, { code: error.code ?? "bad_request" });
  return say(200, { ok: true });
});
