// Sends whatever's sitting in order_notifications with status = 'pending'
// via Resend, then marks each row 'sent' or 'failed'. This is the one
// piece the earlier queue work deliberately left out until an email
// provider existed — now it does (Resend).
//
// Triggered from the frontend right after the moment that creates a
// notification row (order placed, admin changes fulfillment status) —
// fire-and-forget, not on the critical path of either action. Also safe to
// call with no body (processes whatever's pending) for manual retry later.
//
// RESEND_API_KEY is a server-side secret (Edge Function secret via
// `supabase secrets set`) — never a VITE_* var, never touched by React.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const RESEND_FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL") ?? "Queen Egypt <onboarding@resend.dev>";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sendViaResend(to: string, subject: string, text: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: RESEND_FROM_EMAIL, to: [to], subject, text }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Resend API error (${response.status}): ${body.slice(0, 500)}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: { reason: "method_not_allowed" } }, 405);
  }

  // Basic protection against anonymous abuse — must be a real signed-in
  // session (customer who just placed an order, or admin who just updated
  // one), not admin-gated specifically since either caller is legitimate.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: { reason: "not_authenticated" } }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
  const {
    data: { user },
  } = await callerClient.auth.getUser();

  if (!user) {
    return jsonResponse({ error: { reason: "not_authenticated" } }, 401);
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    // No body is fine — process whatever's pending.
  }
  const orderId = typeof body?.orderId === "string" ? body.orderId : null;

  // Service-role client: reads/updates order_notifications regardless of
  // the caller's own RLS visibility (a customer isn't an admin and
  // couldn't otherwise see this table at all, but they're allowed to
  // trigger sending for the order they just placed).
  const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let query = serviceClient.from("order_notifications").select("id, recipient_email, subject, body").eq("status", "pending").limit(20);
  if (orderId) query = query.eq("order_id", orderId);

  const { data: pending, error: fetchError } = await query;

  if (fetchError) {
    console.error("[send-order-notifications] failed to fetch pending notifications", fetchError);
    return jsonResponse({ error: { reason: "fetch_failed" } }, 500);
  }

  let sent = 0;
  let failed = 0;

  for (const notification of pending ?? []) {
    try {
      await sendViaResend(notification.recipient_email, notification.subject, notification.body);
      await serviceClient
        .from("order_notifications")
        .update({ status: "sent", sent_at: new Date().toISOString(), error: null })
        .eq("id", notification.id);
      sent += 1;
    } catch (err) {
      console.error("[send-order-notifications] failed to send", notification.id, err);
      await serviceClient
        .from("order_notifications")
        .update({ status: "failed", error: String(err instanceof Error ? err.message : err).slice(0, 500) })
        .eq("id", notification.id);
      failed += 1;
    }
  }

  return jsonResponse({ sent, failed });
});
