import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function signatureFor(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const secret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!url || !anon || !service || !secret) return json({ error: "Payment verification is not configured." }, 503);

    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "Please sign in." }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Your session is invalid." }, 401);

    const body = await req.json();
    const subscriptionId = String(body?.razorpay_subscription_id ?? "");
    const paymentId = String(body?.razorpay_payment_id ?? "");
    const supplied = String(body?.razorpay_signature ?? "");
    if (!subscriptionId || !paymentId || !supplied) return json({ error: "Missing payment verification details." }, 400);

    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: local, error: lookupError } = await admin.from("careerpro_subscriptions")
      .select("id,status").eq("user_id", user.id).eq("razorpay_subscription_id", subscriptionId).maybeSingle();
    if (lookupError || !local) return json({ error: "Subscription does not belong to this account." }, 404);

    const expected = await signatureFor(secret, paymentId + "|" + subscriptionId);
    if (!safeEqual(expected, supplied.toLowerCase())) return json({ error: "Payment signature could not be verified." }, 400);

    if (local.status !== "active") {
      const { error: updateError } = await admin.from("careerpro_subscriptions")
        .update({ status: "authenticated", updated_at: new Date().toISOString() })
        .eq("id", local.id).eq("user_id", user.id);
      if (updateError) throw updateError;
    }
    return json({ verified: true, status: local.status === "active" ? "active" : "authenticated",
      message: "Payment signature verified. Feature access will be enabled after Razorpay confirms subscription activation." });
  } catch (error) {
    console.error("verify-subscription-payment error", error);
    return json({ error: "Could not verify payment. Please contact support before trying to pay again." }, 500);
  }
});
