import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://freelancersumit2344-tech.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 410) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

// CareerPro policy is manual renewal only. This legacy endpoint previously
// created long-running Razorpay subscriptions and is intentionally disabled.
// Existing subscription records are not modified by this endpoint.
Deno.serve((req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  return json({
    success: false,
    code: "MANUAL_RENEWAL_ONLY",
    error: "Automatic recurring subscriptions are disabled. Please use the one-time CareerPro order checkout to purchase or renew manually."
  }, 410);
});