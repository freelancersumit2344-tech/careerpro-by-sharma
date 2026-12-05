import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={ "Access-Control-Allow-Origin":"https://freelancersumit2344-tech.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS" };
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const ADMIN_EMAIL="freelancersumit2344@gmail.com";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({success:false,error:"Method not allowed."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return reply({success:false,error:"Admin service is not fully configured."},503);
  const authHeader=req.headers.get("Authorization");
  if(!authHeader)return reply({success:false,error:"Please sign in."},401);
  const authClient=createClient(url,anon,{global:{headers:{Authorization:authHeader}}});
  const {data:{user},error:authError}=await authClient.auth.getUser();
  if(authError||!user)return reply({success:false,error:"Your session is invalid. Please sign in again."},401);
  if((user.email||"").toLowerCase()!==ADMIN_EMAIL)return reply({success:false,error:"You are not authorized to access the admin dashboard."},403);
  const db=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const body=await req.json().catch(()=>({})),action=String(body.action||"dashboard");
  if(action==="customers"){
   const q=String(body.query||"").trim().slice(0,120),page=Math.max(1,Math.min(100,Number(body.page)||1)),size=20;
   let query=db.from("profiles").select("id,full_name,created_at").order("created_at",{ascending:false}).range((page-1)*size,page*size-1);
   if(q&&/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(q))query=query.eq("id",q);
   else if(q&&!q.includes("@"))query=query.ilike("full_name","%"+q.replace(/[%_\\\\]/g,"")+"%");
   const {data:profiles,error}=await query;if(error)throw error;
   let customers=(profiles||[]).map(x=>({id:x.id,full_name:x.full_name||"",created_at:x.created_at,email:""}));
   if(q.includes("@")){
    const found=[];for(let pg=1;pg<=10;pg++){const {data,error}=await db.auth.admin.listUsers({page:pg,perPage:1000});if(error)throw error;const us=data?.users||[];found.push(...us.filter(u=>(u.email||"").toLowerCase().includes(q.toLowerCase())));if(us.length<1000)break;}
    customers=found.slice(0,20).map(u=>({id:u.id,email:u.email||"",full_name:u.user_metadata?.full_name||u.user_metadata?.name||"",created_at:u.created_at}));
   }else customers=await Promise.all(customers.map(async u=>{const {data}=await db.auth.admin.getUserById(u.id);return {...u,email:data?.user?.email||""};}));
   return reply({success:true,customers,page,has_more:(profiles||[]).length===size});
  }
  if(action==="customer_detail"){
   const uid=String(body.user_id||"");if(!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(uid))return reply({success:false,error:"Select a valid customer."},400);
   const [{data:au,error:ae},{data:pr,error:pe}]=await Promise.all([db.auth.admin.getUserById(uid),db.from("profiles").select("id,full_name,created_at").eq("id",uid).maybeSingle()]);
   if(ae)throw ae;if(pe)throw pe;if(!au?.user)return reply({success:false,error:"Customer not found."},404);
   const specs=[
    ["resumes",()=>db.from("resumes").select("id,title,created_at,updated_at").eq("user_id",uid).order("created_at",{ascending:false}).limit(100)],
    ["subscriptions",()=>db.from("careerpro_subscriptions").select("id,plan_code,status,billing_interval,created_at,access_starts_at,access_ends_at,current_period_start,current_period_end").eq("user_id",uid).order("created_at",{ascending:false}).limit(50)],
    ["payments",()=>db.from("careerpro_payments").select("id,plan_code,amount,currency,status,created_at,verified_at,billing_interval").eq("user_id",uid).order("created_at",{ascending:false}).limit(100)],
    ["usage",()=>db.from("careerpro_subscription_usage").select("feature_code,usage_month,usage_count,updated_at").eq("user_id",uid).order("usage_month",{ascending:false}).limit(100)],
    ["ats_checks",()=>db.from("ats_score_checks").select("id,check_source,score,created_at,subscription_id").eq("user_id",uid).order("created_at",{ascending:false}).limit(100)],
    ["ats_subscriptions",()=>db.from("ats_subscriptions").select("id,plan_code,status,payment_status,amount_inr,starts_at,ends_at,created_at").eq("user_id",uid).order("created_at",{ascending:false}).limit(50)],
    ["ats_periods",()=>db.from("ats_subscription_periods").select("subscription_id,period_number,starts_at,ends_at,checks_allocated,checks_used").eq("user_id",uid).order("period_number").limit(100)],
    ["aptitude_attempts",()=>db.from("aptitude_attempts").select("id,category,question_count,score,correct_count,access_source,status,started_at,submitted_at").eq("user_id",uid).order("started_at",{ascending:false}).limit(100)],
    ["job_applications",()=>db.from("job_applications").select("id,company,job_title,status,applied_date,created_at").eq("user_id",uid).order("created_at",{ascending:false}).limit(100)],
    ["orders",()=>db.from("orders").select("id,amount_inr,status,created_at,payment_reference").eq("user_id",uid).order("created_at",{ascending:false}).limit(100)],
    ["email_notifications",()=>db.from("careerpro_email_notifications").select("id,email_type,status,created_at,sent_at,last_error").eq("user_id",uid).order("created_at",{ascending:false}).limit(50)],
    ["aptitude_paid_access",()=>db.from("aptitude_paid_access").select("package_code,status,access_starts_at,access_ends_at,created_at").eq("user_id",uid).order("created_at",{ascending:false}).limit(50)],
    ["ats_free_claim",()=>db.from("ats_free_check_claims").select("used_at").eq("user_id",uid).maybeSingle()],
    ["aptitude_free_claim",()=>db.from("aptitude_free_claims").select("claimed_at,attempt_id").eq("user_id",uid).maybeSingle()]
   ];
   const vals=await Promise.all(specs.map(async ([k,fn])=>[k,await fn()]));const failed=vals.filter(([k,v])=>v.error);if(failed.length){console.error("Customer detail read errors",failed.map(([k,v])=>({table:k,error:v.error.message})));throw new Error("Some customer details could not be loaded.");}
   const rec=Object.fromEntries(vals.map(([k,v])=>[k,(k==="ats_free_claim"||k==="aptitude_free_claim")?(v.data?[v.data]:[]):(v.data||[])]));const paid=rec.payments.filter(x=>x.status==="paid"&&x.currency==="INR").reduce((n,x)=>n+Number(x.amount||0),0)/100;
   rec.payments=rec.payments.map(x=>({...x,amount_inr:Number(x.amount||0)/100}));
   return reply({success:true,customer:{id:uid,email:au.user.email||"",full_name:pr?.full_name||au.user.user_metadata?.full_name||au.user.user_metadata?.name||"",created_at:pr?.created_at||au.user.created_at||null},summary:{resume_count:rec.resumes.length,careerpro_payments:rec.payments.length,careerpro_paid_inr:paid,ats_checks:rec.ats_checks.length,ats_free_claimed:!!rec.ats_free_claim[0],aptitude_attempts:rec.aptitude_attempts.length,job_applications:rec.job_applications.length},records:rec});
  }
  if(action!=="dashboard")return reply({success:false,error:"Unknown admin action."},400);

  const monthStart=new Date();monthStart.setDate(1);monthStart.setHours(0,0,0,0);
  const since=monthStart.toISOString();
  const sixMonths=new Date();sixMonths.setDate(1);sixMonths.setHours(0,0,0,0);sixMonths.setMonth(sixMonths.getMonth()-5);
  const [customers,resumes,subscriptions,payments,allPaid,paidMonth,ats,aptitude,pendingEmails,failedEmails,recentPayments,recentSubs,customerDates,paidHistory,allPayments]=await Promise.all([
   db.from("profiles").select("id",{count:"exact",head:true}),
   db.from("resumes").select("id",{count:"exact",head:true}),
   db.from("careerpro_subscriptions").select("id,status,access_starts_at,access_ends_at,current_period_start,current_period_end",{count:"exact"}),
   db.from("careerpro_payments").select("id,amount,status,created_at,plan_code,verified_at").order("created_at",{ascending:false}).limit(500),
   db.from("careerpro_payments").select("amount,verified_at,currency").eq("status","paid"),
   db.from("careerpro_payments").select("amount,verified_at,currency").eq("status","paid").gte("verified_at",since),
   db.from("ats_score_checks").select("id",{count:"exact",head:true}).gte("created_at",since),
   db.from("aptitude_attempts").select("id,status,score",{count:"exact"}).gte("created_at",since),
   db.from("careerpro_email_notifications").select("id",{count:"exact",head:true}).eq("status","pending"),
   db.from("careerpro_email_notifications").select("id",{count:"exact",head:true}).eq("status","failed"),
   db.from("careerpro_payments").select("id,amount,status,created_at,plan_code,verified_at,user_id").order("created_at",{ascending:false}).limit(12),
   db.from("careerpro_subscriptions").select("id,plan_code,status,created_at,access_ends_at,user_id").order("created_at",{ascending:false}).limit(12),
   db.from("profiles").select("created_at"),
   db.from("careerpro_payments").select("amount,status,verified_at,currency,created_at"),
   db.from("careerpro_payments").select("status")
  ]);
  const named=[["customers",customers],["resumes",resumes],["subscriptions",subscriptions],["payments",payments],["allPaid",allPaid],["paidMonth",paidMonth],["ats",ats],["aptitude",aptitude],["pendingEmails",pendingEmails],["failedEmails",failedEmails],["recentPayments",recentPayments],["recentSubs",recentSubs],["customerDates",customerDates],["paidHistory",paidHistory],["allPayments",allPayments]];
  const errs=named.filter(([,x])=>x.error);
  if(errs.length){console.error("Admin query errors",JSON.stringify(errs.map(([name,x])=>({name,error:x.error}))));return reply({success:false,error:"Some admin metrics could not be loaded. Please retry."},500);}
  const now=Date.now();
  const active=(subscriptions.data||[]).filter(s=>s.status==="active"&&(!s.access_starts_at&&!s.current_period_start||new Date(s.access_starts_at||s.current_period_start).getTime()<=now)&&(!s.access_ends_at&&!s.current_period_end||new Date(s.access_ends_at||s.current_period_end).getTime()>now)).length;
  const totalPaid=(allPaid.data||[]).reduce((n,p)=>n+Number(p.amount||0),0);
  const paidThisMonth=(paidMonth.data||[]).reduce((n,p)=>n+Number(p.amount||0),0);
  const monthKeys=Array.from({length:6},(_,i)=>{const d=new Date(sixMonths);d.setMonth(d.getMonth()+i);return d.toISOString().slice(0,7);});
  const monthlyRevenue=monthKeys.map(month=>({month,revenue_inr:(paidHistory.data||[]).filter(p=>p.status==="paid"&&p.currency==="INR"&&p.verified_at?.slice(0,7)===month).reduce((n,p)=>n+Number(p.amount||0),0)/100}));
  const customerGrowth=monthKeys.map(month=>({month,customers:(customerDates.data||[]).filter(p=>p.created_at?.slice(0,7)===month).length}));
  const planCounts=Object.entries((subscriptions.data||[]).reduce((a,s)=>{const k=s.plan_code||"unknown";a[k]=(a[k]||0)+1;return a;},{})).map(([plan,count])=>({plan,count}));
  const paymentStatuses=Object.entries((allPayments.data||[]).reduce((a,p)=>{const k=p.status||"unknown";a[k]=(a[k]||0)+1;return a;},{})).map(([status,count])=>({status,count}));
  const aptitudeRows=aptitude.data||[];
  return reply({success:true,generated_at:new Date().toISOString(),metrics:{customers:customers.count||0,resumes:resumes.count||0,subscriptions:subscriptions.count||0,active_memberships:active,total_paid_inr:(allPaid.data||[]).filter(p=>p.currency==="INR").reduce((n,p)=>n+Number(p.amount||0),0)/100,paid_this_month_inr:(paidMonth.data||[]).filter(p=>p.currency==="INR").reduce((n,p)=>n+Number(p.amount||0),0)/100,ats_checks_this_month:ats.count||0,aptitude_attempts_this_month:aptitude.count||0,aptitude_completed_this_month:aptitudeRows.filter(x=>x.status==="completed").length,aptitude_in_progress:aptitudeRows.filter(x=>x.status==="in_progress").length,pending_emails:pendingEmails.count||0,failed_emails:failedEmails.count||0},analytics:{monthly_revenue:monthlyRevenue,customer_growth:customerGrowth,plan_breakdown:planCounts,payment_statuses:paymentStatuses},recent_payments:(recentPayments.data||[]).map(p=>({id:p.id,amount_inr:Number(p.amount||0)/100,status:p.status,created_at:p.verified_at||p.created_at,plan_code:p.plan_code,user_id:p.user_id})),recent_subscriptions:recentSubs.data||[]});
 }catch(error){console.error("CareerPro admin error",error);return reply({success:false,error:"Admin dashboard could not be loaded. Please try again."},500);}
});