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

const planConfig: Record<string, { env: string; code: string }> = {
  career_basic: { env: "RAZORPAY_PLAN_BASIC", code: "career_basic" },
  career_plus: { env: "RAZORPAY_PLAN_PLUS", code: "career_plus" },
  career_pro: { env: "RAZORPAY_PLAN_PRO", code: "career_pro" },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !keyId || !keySecret) {
      throw new Error("Subscription service is not fully configured.");
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in first." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: "Your login session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const planCode = String(body?.plan_code ?? "");
    const selectedPlan = planConfig[planCode];
    if (!selectedPlan) return json({ error: "Choose a valid subscription plan." }, 400);

    const razorpayPlanId = Deno.env.get(selectedPlan.env);
    if (!razorpayPlanId) return json({ error: `Razorpay plan ID is missing for ${planCode}.` }, 503);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: plan, error: planError } = await admin
      .from("careerpro_plans")
      .select("plan_code,plan_name,amount_paise,is_active")
      .eq("plan_code", planCode)
      .eq("is_active", true)
      .single();
    if (planError || !plan) return json({ error: "This plan is currently unavailable." }, 404);

    const { data: existing } = await admin
      .from("careerpro_subscriptions")
      .select("id,status,razorpay_subscription_id")
      .eq("user_id", user.id)
      .in("status", ["created", "authenticated", "active", "pending"])
      .limit(1)
      .maybeSingle();

    if (existing?.status === "active") {
      return json({ error: "You already have an active subscription. Manage or cancel it before starting another plan." }, 409);
    }
    if (existing?.razorpay_subscription_id) {
      return json({ error: "A subscription is already awaiting payment or authentication. Please finish that checkout or contact support." }, 409);
    }

    const { data: localRow, error: insertError } = await admin
      .from("careerpro_subscriptions")
      .insert({ user_id: user.id, plan_code: planCode, status: "created" })
      .select("id")
      .single();
    if (insertError || !localRow) throw new Error("Could not start your subscription. Please try again.");

    const basicAuth = btoa(`${keyId}:${keySecret}`);
    const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        plan_id: razorpayPlanId,
        total_count: 1200,
        quantity: 1,
        customer_notify: true,
        notes: {
          careerpro_user_id: user.id,
          careerpro_plan_code: planCode,
          careerpro_local_subscription_id: localRow.id,
        },
      }),
    });

    const result = await response.json();
    if (!response.ok || !result?.id) {
      await admin.from("careerpro_subscriptions").delete().eq("id", localRow.id);
      console.error("Razorpay subscription creation failed", result);
      return json({ error: "Razorpay could not create the subscription. Please try again later." }, 502);
    }

    const { error: updateError } = await admin
      .from("careerpro_subscriptions")
      .update({ razorpay_subscription_id: result.id, status: result.status ?? "created" })
      .eq("id", localRow.id);
    if (updateError) {
      console.error("Could not save Razorpay subscription ID", updateError);
      return json({ error: "Subscription was created but could not be linked to your account. Contact support before retrying." }, 500);
    }

    return json({
      key_id: keyId,
      subscription_id: result.id,
      short_url: result.short_url ?? null,
      plan: { code: plan.plan_code, name: plan.plan_name, amount_paise: plan.amount_paise },
    });
  } catch (error) {
    console.error("create-subscription error", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
