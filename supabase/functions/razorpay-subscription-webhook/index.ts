import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
      console.error("Webhook environment is incomplete");
      return json({ error: "Webhook is not configured" }, 500);
    }

    const rawBody = await req.text();
    const suppliedSignature = req.headers.get("x-razorpay-signature") ?? "";
    const expectedSignature = await hmacHex(webhookSecret, rawBody);
    if (!suppliedSignature || !safeEqual(expectedSignature, suppliedSignature.toLowerCase())) {
      return json({ error: "Invalid webhook signature" }, 401);
    }

    const payload = JSON.parse(rawBody);
    const eventId = req.headers.get("x-razorpay-event-id");
    const eventType = String(payload?.event ?? "");
    if (!eventId || !eventType) return json({ error: "Missing event metadata" }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { error: eventInsertError } = await admin
      .from("careerpro_razorpay_webhook_events")
      .insert({ razorpay_event_id: eventId, event_type: eventType });
    if (eventInsertError?.code === "23505") return json({ received: true, duplicate: true });
    if (eventInsertError) throw eventInsertError;

    const entity = payload?.payload?.subscription?.entity;
    if (!entity?.id) {
      await admin.from("careerpro_razorpay_webhook_events")
        .update({ processed_at: new Date().toISOString() }).eq("razorpay_event_id", eventId);
      return json({ received: true, ignored: true });
    }

    const statusMap: Record<string, string> = {
      "subscription.activated": "active",
      "subscription.charged": "active",
      "subscription.authenticated": "authenticated",
      "subscription.pending": "pending",
      "subscription.halted": "halted",
      "subscription.cancelled": "cancelled",
      "subscription.paused": "paused",
      "subscription.resumed": "active",
      "subscription.completed": "completed",
    };
    const mappedStatus = statusMap[eventType];
    if (!mappedStatus) {
      await admin.from("careerpro_razorpay_webhook_events")
        .update({ processed_at: new Date().toISOString() }).eq("razorpay_event_id", eventId);
      return json({ received: true, ignored: true });
    }

    const update: Record<string, unknown> = {
      status: mappedStatus,
      updated_at: new Date().toISOString(),
    };
    if (entity.current_start) update.current_period_start = new Date(entity.current_start * 1000).toISOString();
    if (entity.current_end) update.current_period_end = new Date(entity.current_end * 1000).toISOString();
    if (entity.charge_at) update.next_charge_at = new Date(entity.charge_at * 1000).toISOString();
    if (mappedStatus === "cancelled") update.cancelled_at = new Date().toISOString();

    const { error: updateError } = await admin
      .from("careerpro_subscriptions")
      .update(update)
      .eq("razorpay_subscription_id", entity.id);
    if (updateError) throw updateError;

    await admin.from("careerpro_razorpay_webhook_events")
      .update({ processed_at: new Date().toISOString(), processing_error: null })
      .eq("razorpay_event_id", eventId);

    return json({ received: true });
  } catch (error) {
    console.error("razorpay-subscription-webhook error", error);
    return json({ error: "Webhook processing failed" }, 500);
  }
});
