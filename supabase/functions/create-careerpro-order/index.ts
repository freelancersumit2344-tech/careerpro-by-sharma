import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://freelancersumit2344-tech.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required." }, 405);

  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "Please sign in before checkout." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const keyId = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
    const secret = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";

    // This endpoint is deliberately test-mode only until the merchant completes testing.
    if (!keyId.startsWith("rzp_test_") || !secret) {
      return json({ error: "Test checkout is not configured yet. Add Razorpay TEST mode credentials to Supabase Edge Function secrets. Live payments are deliberately blocked." }, 503);
    }

    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Your login session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const planCode = String(body?.plan_code ?? "");
    const allowed = new Set([
      "starter_monthly","starter_quarterly","starter_yearly",
      "professional_monthly","professional_quarterly","professional_yearly",
      "premium_monthly","premium_quarterly","premium_yearly"
    ]);
    if (!allowed.has(planCode)) return json({ error: "Choose a valid CareerPro plan." }, 400);

    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: plan, error: planError } = await admin.from("careerpro_plans")
      .select("plan_code,plan_name,amount_paise,billing_interval,feature_limits")
      .eq("plan_code", planCode).eq("is_active", true).single();
    if (planError || !plan) return json({ error: "This plan is currently unavailable." }, 404);

    const { data: activeRows, error: activeLookupError } = await admin.from("careerpro_subscriptions")
      .select("id,access_starts_at,access_ends_at,current_period_start,current_period_end")
      .eq("user_id", user.id).eq("status", "active")
      .order("created_at", { ascending: false }).limit(20);
    if (activeLookupError) {
      console.error("Active membership lookup failed", activeLookupError);
      return json({ error: "Could not verify your current membership. Please try again." }, 500);
    }
    const nowMs = Date.now();
    const hasActiveMembership = (activeRows || []).some((row: any) => {
      const start = row.access_starts_at || row.current_period_start;
      const end = row.access_ends_at || row.current_period_end;
      return (!start || new Date(start).getTime() <= nowMs) &&
        (!end || new Date(end).getTime() > nowMs);
    });
    if (hasActiveMembership) {
      return json({ error: "You already have an active membership. Manual renewal or plan changes are available after the current access period ends." }, 409);
    }

    const receipt = "cp_" + crypto.randomUUID().replaceAll("-", "").slice(0, 18);
    const rpResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(keyId + ":" + secret), "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: plan.amount_paise, currency: "INR", receipt,
        notes: { careerpro_user_id: user.id, careerpro_plan_code: planCode, billing_interval: plan.billing_interval }
      })
    });
    const order = await rpResponse.json();
    if (!rpResponse.ok || !order?.id) {
      console.error("Razorpay order create failed", order);
      return json({ error: "Razorpay could not create the test payment order." }, 502);
    }

    const { data: sub, error: subError } = await admin.from("careerpro_subscriptions").insert({
      user_id: user.id, plan_code: planCode, status: "created",
      billing_interval: plan.billing_interval, razorpay_order_id: order.id,
      amount_paid_paise: plan.amount_paise
    }).select("id").single();
    if (subError || !sub) {
      console.error("Pending subscription insert failed", subError);
      return json({ error: "Could not create the pending membership record." }, 500);
    }

    const { error: payError } = await admin.from("careerpro_payments").insert({
      user_id: user.id, plan_code: planCode, amount: plan.amount_paise,
      currency: "INR", razorpay_order_id: order.id, status: "pending",
      billing_interval: plan.billing_interval, subscription_id: sub.id
    });
    if (payError) {
      await admin.from("careerpro_subscriptions").delete().eq("id", sub.id);
      console.error("Pending payment insert failed", payError);
      return json({ error: "Could not save the payment record." }, 500);
    }

    return json({
      order_id: order.id, amount: order.amount, currency: order.currency,
      key_id: keyId, plan_name: plan.plan_name, plan_code: planCode,
      billing_interval: plan.billing_interval, subscription_id: sub.id,
      customer_email: user.email
    });
  } catch (error) {
    console.error("create-careerpro-order error", error);
    return json({ error: "Checkout could not be started. Please try again." }, 500);
  }
});