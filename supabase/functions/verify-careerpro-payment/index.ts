import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://freelancersumit2344-tech.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required." }, 405);

  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json({ error: "Please sign in." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const keyId = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
    const secret = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";
    if (!keyId.startsWith("rzp_test_") || !secret) return json({ error: "Test payment verification is not configured. Live payments are blocked." }, 503);

    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Invalid login session." }, 401);

    const body = await req.json();
    const orderId = String(body?.razorpay_order_id ?? "");
    const paymentId = String(body?.razorpay_payment_id ?? "");
    const signature = String(body?.razorpay_signature ?? "");
    if (!orderId || !paymentId || !signature) return json({ error: "Missing payment verification details." }, 400);

    const expected = await hmacHex(secret, orderId + "|" + paymentId);
    if (!safeEqual(expected, signature)) return json({ error: "Invalid Razorpay payment signature." }, 400);

    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: payment, error: lookupError } = await admin.from("careerpro_payments")
      .select("id,user_id,plan_code,amount,currency,status,subscription_id,razorpay_payment_id")
      .eq("razorpay_order_id", orderId).eq("user_id", user.id).single();
    if (lookupError || !payment) return json({ error: "Payment order not found for this account." }, 404);

    if (payment.status === "paid") {
      if (payment.razorpay_payment_id === paymentId) return json({ success: true, message: "Payment already verified." });
      return json({ error: "This order has already been completed." }, 409);
    }
    if (payment.status !== "pending") return json({ error: "This order is not pending." }, 409);

    const rp = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(paymentId), {
      headers: { Authorization: "Basic " + btoa(keyId + ":" + secret) }
    });
    const rpPayment = await rp.json();
    if (!rp.ok || rpPayment.order_id !== orderId || rpPayment.amount !== payment.amount ||
        rpPayment.currency !== "INR" || rpPayment.status !== "captured") {
      return json({ error: "Razorpay has not confirmed a captured payment matching this order." }, 400);
    }

    const { data: plan, error: planError } = await admin.from("careerpro_plans")
      .select("plan_code,plan_name,billing_interval,feature_limits").eq("plan_code", payment.plan_code).eq("is_active", true).single();
    if (planError || !plan) return json({ error: "Purchased plan could not be verified." }, 500);

    const months = Number(plan.feature_limits?.billing_months ?? 0);
    if (![1,3,12].includes(months)) return json({ error: "Invalid plan duration configuration." }, 500);

    const now = new Date();
    const end = new Date(now);
    end.setUTCMonth(end.getUTCMonth() + months);

    const { data: updatedPayment, error: paymentUpdateError } = await admin.from("careerpro_payments")
      .update({ status: "paid", razorpay_payment_id: paymentId, verified_at: now.toISOString() })
      .eq("id", payment.id).eq("status", "pending").select("id").maybeSingle();
    if (paymentUpdateError || !updatedPayment) return json({ error: "Payment record could not be confirmed. Contact support before retrying." }, 500);

    const { data: activated, error: activationError } = await admin.from("careerpro_subscriptions")
      .update({
        status: "active", razorpay_order_id: orderId, razorpay_payment_id: paymentId,
        amount_paid_paise: payment.amount, billing_interval: plan.billing_interval,
        current_period_start: now.toISOString(), current_period_end: end.toISOString(),
        access_starts_at: now.toISOString(), access_ends_at: end.toISOString(),
        updated_at: now.toISOString()
      })
      .eq("id", payment.subscription_id).eq("user_id", user.id).eq("status", "created")
      .select("id").maybeSingle();

    if (activationError || !activated) {
      console.error("Payment captured but membership activation failed", activationError);
      return json({ error: "Payment was captured, but membership activation needs support review. Please contact CareerPro with your payment ID." }, 500);
    }

    // Send a purchase confirmation only after Razorpay capture and membership activation.
    // Email delivery is best-effort and must never reverse a successful payment.
    let emailSent = false;
    let emailMessage = "Email confirmation is pending sender configuration.";
    const recipient = user.email ?? "";
    const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const fromEmail = Deno.env.get("CAREERPRO_FROM_EMAIL") ?? "";
    if (recipient && resendKey && fromEmail) {
      const monthsLabel = months === 1 ? "1 month" : months === 3 ? "3 months" : "12 months";
      const limits = plan.feature_limits ?? {};
      const money = (payment.amount / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
      const dateFmt = (value: Date) => value.toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" });
      const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]!));
      const featureRows = [
        ["Resume Builder", limits.resume_limit, "resumes"],
        ["Cover Letter Creator", limits.cover_letter_limit, "letters"],
        ["Naukri Optimization", limits.naukri_optimizations, "uses"],
        ["LinkedIn Optimization", limits.linkedin_optimizations, "uses"],
        ["AI Interview Preparation", limits.interview_sessions, "sessions"],
        ["ATS Checker / AI Resume Scorer", limits.ats_checks_per_month, "score checks per month"],
        ["PDF and Word downloads", limits.pdf_word_download ? "Included" : "Not included", ""],
        ["Advanced AI", limits.advanced_ai ? "Included" : "Not included", ""]
      ];
      const rowsHtml = featureRows.map(([label, value, unit]) =>
        `<tr><td style="padding:10px;border-bottom:1px solid #e8edf3">${esc(label)}</td><td style="padding:10px;border-bottom:1px solid #e8edf3;text-align:right"><b>${esc(value)} ${esc(unit)}</b></td></tr>`
      ).join("");
      const html = `<!doctype html><html><body style="margin:0;background:#f4f7fb;font-family:Arial,sans-serif;color:#172b4d">
      <div style="max-width:640px;margin:24px auto;background:#fff;border:1px solid #e5eaf1;border-radius:14px;overflow:hidden">
      <div style="background:#1769aa;color:#fff;padding:24px 28px"><h1 style="margin:0;font-size:23px">CareerPro by Sharma</h1><p style="margin:8px 0 0">Payment confirmation and package details</p></div>
      <div style="padding:26px 28px"><h2 style="margin:0 0 8px;color:#16834a">Payment successful</h2>
      <p>Hello ${esc(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "there")},</p>
      <p>Thank you for choosing CareerPro. Your membership is active.</p>
      <h3>Package details</h3><p><b>${esc(plan.plan_name ?? payment.plan_code)}</b> · ${esc(monthsLabel)}</p>
      <table style="width:100%;border-collapse:collapse"><tbody>${rowsHtml}</tbody></table>
      <h3 style="margin-top:24px">Payment details</h3>
      <table style="width:100%;border-collapse:collapse">
      <tr><td style="padding:7px 0;color:#64748b">Amount paid</td><td style="padding:7px 0;text-align:right"><b>${esc(money)}</b></td></tr>
      <tr><td style="padding:7px 0;color:#64748b">Payment ID</td><td style="padding:7px 0;text-align:right">${esc(paymentId)}</td></tr>
      <tr><td style="padding:7px 0;color:#64748b">Order ID</td><td style="padding:7px 0;text-align:right">${esc(orderId)}</td></tr>
      <tr><td style="padding:7px 0;color:#64748b">Payment date</td><td style="padding:7px 0;text-align:right">${esc(dateFmt(now))}</td></tr>
      <tr><td style="padding:7px 0;color:#64748b">Payment status</td><td style="padding:7px 0;text-align:right"><b style="color:#16834a">Paid</b></td></tr>
      </table>
      <h3 style="margin-top:24px">Membership validity</h3>
      <p>Starts: <b>${esc(dateFmt(now))}</b><br>Expires: <b>${esc(dateFmt(end))}</b></p>
      <p>Renewal is manual. CareerPro will not automatically charge your payment method.</p>
      <p style="margin-top:28px"><a href="https://freelancersumit2344-tech.github.io/careerpro-by-sharma/" style="background:#1769aa;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block">Visit CareerPro</a></p>
      <p style="font-size:12px;color:#64748b;margin-top:28px">Please keep this email as your payment confirmation. This email is generated from CareerPro and Razorpay transaction records.</p>
      </div></div></body></html>`;
      const textBody = `CareerPro by Sharma - Payment successful\nPackage: ${plan.plan_name ?? payment.plan_code}\nAmount paid: ${money}\nPayment ID: ${paymentId}\nOrder ID: ${orderId}\nValidity: ${dateFmt(now)} to ${dateFmt(end)}\nRenewal: Manual only. No automatic charges.`;
      try {
        const { error: noticeError } = await admin.from("careerpro_email_notifications").upsert({
          payment_id: payment.id, user_id: user.id, recipient_email: recipient,
          email_type: "purchase_confirmation", status: "pending", last_error: null
        }, { onConflict: "payment_id" });
        if (noticeError) throw new Error("Could not record email notification.");
        const mailResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
          body: JSON.stringify({ from: fromEmail, to: [recipient], subject: "Your CareerPro package is active - payment receipt", html, text: textBody })
        });
        const mailResult = await mailResponse.json();
        if (!mailResponse.ok || !mailResult?.id) throw new Error("Email provider rejected the message.");
        await admin.from("careerpro_email_notifications").update({
          status: "sent", provider_message_id: mailResult.id, sent_at: new Date().toISOString(),
          last_error: null, updated_at: new Date().toISOString()
        }).eq("payment_id", payment.id);
        emailSent = true;
        emailMessage = "Purchase confirmation email sent.";
      } catch (mailError) {
        console.error("CareerPro purchase email failed", mailError);
        await admin.from("careerpro_email_notifications").upsert({
          payment_id: payment.id, user_id: user.id, recipient_email: recipient || "unavailable",
          email_type: "purchase_confirmation", status: "failed",
          last_error: "Email delivery failed; payment and membership remain successful."
        }, { onConflict: "payment_id" });
        emailMessage = "Payment succeeded; email delivery needs configuration or retry.";
      }
    } else {
      console.log("Purchase email not sent: RESEND_API_KEY or CAREERPRO_FROM_EMAIL is not configured.");
    }

    return json({
      success: true, message: "Payment verified and CareerPro membership activated.",
      plan_code: payment.plan_code, starts_at: now.toISOString(), ends_at: end.toISOString(),
      email_sent: emailSent, email_message: emailMessage
    });
  } catch (error) {
    console.error("verify-careerpro-payment error", error);
    return json({ error: "Payment verification failed. Please contact support if money was deducted." }, 500);
  }
});