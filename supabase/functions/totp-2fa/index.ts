// TOTP 2FA management: enroll, verify-enroll, disable
// Uses otpauth library for HMAC-SHA1 TOTP (RFC 6238) compatible with
// Google Authenticator / Authy / 1Password.
// All actions are authenticated with the caller's JWT.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import * as OTPAuth from "https://esm.sh/otpauth@9.3.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) return json({ error: "unauthenticated" }, 401);
    const user = userData.user;

    const body = await req.json().catch(() => ({}));
    const action = body.action as "enroll" | "verify_enroll" | "disable" | "verify_login";

    const admin = createClient(supabaseUrl, serviceKey);

    if (action === "enroll") {
      // Generate a new secret and return otpauth URL + base32 secret.
      // Persist as enabled=false until user confirms a code.
      const secret = new OTPAuth.Secret({ size: 20 });
      const totp = new OTPAuth.TOTP({
        issuer: "SafeWork",
        label: user.email ?? user.id,
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret,
      });
      await admin.from("user_2fa").upsert({
        user_id: user.id,
        secret: secret.base32,
        enabled: false,
      });
      return json({ otpauth_url: totp.toString(), secret: secret.base32 });
    }

    if (action === "verify_enroll") {
      const code = String(body.code || "").trim();
      if (!/^\d{6}$/.test(code)) return json({ error: "invalid_code_format" }, 400);
      const { data: row } = await admin.from("user_2fa").select("secret").eq("user_id", user.id).maybeSingle();
      if (!row?.secret) return json({ error: "no_enrollment" }, 400);
      const totp = new OTPAuth.TOTP({
        issuer: "SafeWork",
        label: user.email ?? user.id,
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(row.secret),
      });
      const delta = totp.validate({ token: code, window: 1 });
      if (delta === null) return json({ error: "invalid_code" }, 400);
      await admin
        .from("user_2fa")
        .update({ enabled: true, enrolled_at: new Date().toISOString() })
        .eq("user_id", user.id);
      return json({ success: true });
    }

    if (action === "disable") {
      const code = String(body.code || "").trim();
      const { data: row } = await admin.from("user_2fa").select("secret, enabled").eq("user_id", user.id).maybeSingle();
      if (!row?.enabled) {
        await admin.from("user_2fa").delete().eq("user_id", user.id);
        return json({ success: true });
      }
      if (!/^\d{6}$/.test(code)) return json({ error: "code_required" }, 400);
      const totp = new OTPAuth.TOTP({
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(row.secret),
      });
      if (totp.validate({ token: code, window: 1 }) === null) return json({ error: "invalid_code" }, 400);
      await admin.from("user_2fa").delete().eq("user_id", user.id);
      return json({ success: true });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    console.error("totp-2fa error:", e);
    return json({ error: e instanceof Error ? e.message : "unknown" }, 500);
  }
});
