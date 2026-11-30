import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const statusMap: Record<string, string> = {
  created: "created",
  authenticated: "authenticated",
  active: "active",
  pending: "pending",
  halted: "halted",
  paused: "paused",
  cancelled: "cancelled",
  completed: "completed",
  expired: "completed",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const razorpayKey = Deno.env.get("RAZORPAY_KEY_ID");
    const razorpaySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!supabaseUrl || !anonKey || !serviceKey || !razorpayKey || !razorpaySecret) {
      return json({ error: "Subscription sync is not configured." }, 503);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Your login session is invalid." }, 401);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });
    const { data: local, error: lookupError } = await admin
      .from("careerpro_subscriptions")
      .select("id, plan_code, razorpay_subscription_id, status")
      .eq("user_id", user.id)
      .not("razorpay_subscription_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      console.error("Subscription lookup failed", lookupError);
      return json({ error: "Could not read your subscription record." }, 500);
    }
    if (!local?.razorpay_subscription_id) {
      return json({ synced: false, message: "No Razorpay subscription is linked to this account." });
    }

    const response = await fetch(
      `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(local.razorpay_subscription_id)}`,
      {
        headers: {
          Authorization: `Basic ${btoa(`${razorpayKey}:${razorpaySecret}`)}`,
        },
      },
    );
    const remote = await response.json();
    if (!response.ok) {
      console.error("Razorpay subscription lookup failed", response.status, remote);
      return json({ error: "Razorpay could not confirm the subscription status." }, 502);
    }

    const mapped = statusMap[String(remote.status ?? "")];
    if (!mapped) return json({ error: "Razorpay returned an unrecognised subscription status." }, 502);

    const update: Record<string, unknown> = {
      status: mapped,
      razorpay_customer_id: remote.customer_id ?? null,
      cancel_at_cycle_end: Boolean(remote.cancel_at_cycle_end),
      updated_at: new Date().toISOString(),
    };
    if (remote.current_start) update.current_period_start = new Date(remote.current_start * 1000).toISOString();
    if (remote.current_end) update.current_period_end = new Date(remote.current_end * 1000).toISOString();
    if (remote.charge_at) update.next_charge_at = new Date(remote.charge_at * 1000).toISOString();
    if (mapped === "cancelled" && !local.status.includes("cancel")) {
      update.cancelled_at = new Date().toISOString();
    }

    const { error: updateError } = await admin
      .from("careerpro_subscriptions")
      .update(update)
      .eq("id", local.id)
      .eq("user_id", user.id);
    if (updateError) {
      console.error("Subscription sync update failed", updateError);
      return json({ error: "Could not update your subscription record." }, 500);
    }

    return json({
      synced: true,
      plan_code: local.plan_code,
      status: mapped,
      current_period_end: update.current_period_end ?? null,
      next_charge_at: update.next_charge_at ?? null,
    });
  } catch (error) {
    console.error("sync-subscription-status error", error);
    return json({ error: "Subscription status could not be synchronised." }, 500);
  }
});
