import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS" };
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers:{...corsHeaders,"Content-Type":"application/json"} });
const categories = [
  { id:"quantitative", name:"Quantitative Aptitude", description:"Percentages, ratios, averages, speed, time and work" },
  { id:"logical", name:"Logical Reasoning", description:"Series, patterns, coding, relationships and deduction" },
  { id:"verbal", name:"Verbal Ability", description:"Grammar, vocabulary, sentence correction and comprehension" },
  { id:"data_interpretation", name:"Data Interpretation", description:"Tables, charts, percentages and business calculations" }
];
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:corsHeaders});
  if (req.method !== "POST") return json({error:"Method not allowed."},405);
  const url=Deno.env.get("SUPABASE_URL")||"";
  const anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  if(!url||!anon||!service) return json({error:"Aptitude Test is temporarily unavailable. Please try again later."},503);
  const authHeader=req.headers.get("Authorization")||"";
  const token=authHeader.replace(/^Bearer\s+/i,"");
  if(!token) return json({error:"Please sign in to take an aptitude test."},401);
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}}});
  const {data:{user},error:authError}=await authClient.auth.getUser(token);
  if(authError||!user) return json({error:"Your session has expired. Please sign in again."},401);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const isAdmin=user.id==="e47d174d-321d-4ed6-a263-39953fd96481"||(user.email||"").toLowerCase()==="freelancersumit2344@gmail.com";
  try {
    const body=await req.json();
    const action=String(body.action||"status");
    const now=new Date().toISOString();
    const {data:subs,error:subError}=await db.from("careerpro_subscriptions").select("id,plan_code,status,access_starts_at,access_ends_at,current_period_start,current_period_end").eq("user_id",user.id).eq("status","active").order("created_at",{ascending:false});
    if(subError) throw subError;
    const membership=(subs||[]).find((s:any)=>{
      const start=s.access_starts_at||s.current_period_start;
      const end=s.access_ends_at||s.current_period_end;
      return (!start||new Date(start)<=new Date(now))&&(!end||new Date(end)>new Date(now));
    })||null;
    const {data:claim,error:claimError}=await db.from("aptitude_free_claims").select("claimed_at,attempt_id").eq("user_id",user.id).maybeSingle();
    if(claimError) throw claimError;
    // Also honour pre-existing free attempts created before the claim-at-start fix.
    const {data:priorFreeAttempt,error:priorFreeError}=await db.from("aptitude_attempts").select("id").eq("user_id",user.id).eq("access_source","free").limit(1).maybeSingle();
    if(priorFreeError) throw priorFreeError;
    const {data:paid,error:paidError}=await db.from("aptitude_paid_access").select("id,access_ends_at,status").eq("user_id",user.id).eq("status","active").gt("access_ends_at",now).order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(paidError) throw paidError;
    const hasMembership=Boolean(membership)||isAdmin,hasPaid=Boolean(paid),freeAvailable=!claim&&!priorFreeAttempt||isAdmin;
    if(action==="status"){
      const {data:history,error:historyError}=await db.from("aptitude_attempts").select("id,category,question_count,score,correct_count,status,access_source,started_at,submitted_at").eq("user_id",user.id).eq("status","completed").order("submitted_at",{ascending:false}).limit(30);
      if(historyError) throw historyError;
      const {data:inProgress,error:inProgressError}=await db.from("aptitude_attempts").select("id,access_source,started_at").eq("user_id",user.id).eq("status","in_progress").maybeSingle();
      if(inProgressError) throw inProgressError;
      return json({success:true,categories,access:{free_available:freeAvailable,free_used:Boolean(claim||priorFreeAttempt),membership:hasMembership?membership.plan_code:null,paid_access:hasPaid,in_progress:Boolean(inProgress),can_start:isAdmin||freeAvailable||hasMembership||hasPaid||Boolean(inProgress),admin_unlimited:isAdmin},history:history||[]});
    }
    if(action==="start"){
      const count=Number(body.question_count||10);
      if(![10,20,30].includes(count)) return json({error:"Choose a 10, 20 or 30-question test."},400);
      const category=body.category==="mixed"?null:String(body.category||"");
      if(category&&!categories.some(c=>c.id===category)) return json({error:"Please choose a valid test category."},400);
      const {data:existing}=await db.from("aptitude_attempts").select("id,category,question_count,question_ids,started_at,access_source").eq("user_id",user.id).eq("status","in_progress").maybeSingle();
      if(existing){
        const {data:qs,error:qerr}=await db.from("aptitude_questions").select("id,category,question,options,difficulty").in("id",existing.question_ids);
        if(qerr) throw qerr;
        const ordered=existing.question_ids.map((id:string)=>qs.find((q:any)=>q.id===id)).filter(Boolean);
        return json({success:true,attempt_id:existing.id,questions:ordered,started_at:existing.started_at,question_count:existing.question_count,resumed:true,access_source:existing.access_source});
      }
      let source=isAdmin?"admin":"free";
      if(!isAdmin&&!freeAvailable){
        if(hasMembership) source="membership";
        else if(hasPaid) source="paid_package";
        else return json({success:false,code:"APTITUDE_ACCESS_REQUIRED",error:"Your free aptitude test has been used. Choose a paid aptitude package or activate a CareerPro membership to continue."},403);
      }
      // Never repeat a question for this customer: exclude questions from every prior attempt,
      // including abandoned attempts, across all categories and access types.
      const {data:priorAttempts,error:priorError}=await db.from("aptitude_attempts").select("question_ids").eq("user_id",user.id);
      if(priorError) throw priorError;
      const previouslySeen=new Set((priorAttempts||[]).flatMap((a:any)=>a.question_ids||[]));
      let query=db.from("aptitude_questions").select("id,category,question,options,difficulty").eq("is_active",true).eq("difficulty","very_hard");
      if(category) query=query.eq("category",category);
      const {data:pool,error:poolError}=await query;
      if(poolError) throw poolError;
      const unseen=(pool||[]).filter((q:any)=>!previouslySeen.has(q.id));
      if(unseen.length<count) return json({error:"You have used all unseen Very Hard questions in this selection. Please choose another category or a shorter test. CareerPro will add more Very Hard questions regularly; previously seen questions will not be repeated."},409);
      const shuffled=[...unseen].sort(()=>Math.random()-.5).slice(0,count);
      const ids=shuffled.map((q:any)=>q.id);
      const {data:attempt,error:insertError}=await db.from("aptitude_attempts").insert({user_id:user.id,category,question_count:count,question_ids:ids,access_source:source}).select("id,started_at").single();
      if(insertError){
        if(insertError.code==="23505") return json({error:"You already have an aptitude test in progress. Refresh to resume it."},409);
        throw insertError;
      }
      // Claim the one-time free test when it starts, not only when it is submitted.
      // This prevents abandoned attempts from reopening unlimited free attempts.
      if(source==="free"){
        const {error:claimInsertError}=await db.from("aptitude_free_claims").insert({user_id:user.id,attempt_id:attempt.id});
        if(claimInsertError){
          await db.from("aptitude_attempts").delete().eq("id",attempt.id).eq("user_id",user.id);
          if(claimInsertError.code==="23505") return json({success:false,code:"APTITUDE_ACCESS_REQUIRED",error:"Your one free aptitude test has already been claimed. Choose an active CareerPro membership or paid aptitude access to continue."},403);
          throw claimInsertError;
        }
      }
      return json({success:true,attempt_id:attempt.id,questions:shuffled,started_at:attempt.started_at,question_count:count,resumed:false,access_source:source});
    }
    if(action==="submit"){
      const attemptId=String(body.attempt_id||"");
      const answers=body.answers&&typeof body.answers==="object"?body.answers:{};
      const {data:attempt,error:attemptError}=await db.from("aptitude_attempts").select("id,user_id,category,question_count,question_ids,access_source,status").eq("id",attemptId).eq("user_id",user.id).maybeSingle();
      if(attemptError) throw attemptError;
      if(!attempt) return json({error:"This aptitude attempt was not found."},404);
      if(attempt.status==="completed") return json({error:"This aptitude test has already been submitted."},409);
      if(attempt.status!=="in_progress") return json({error:"This aptitude test is no longer active."},409);
      const {data:keys,error:keyError}=await db.from("aptitude_questions").select("id,category,options,correct_option,explanation").in("id",attempt.question_ids);
      if(keyError) throw keyError;
      const byId=new Map((keys||[]).map((q:any)=>[q.id,q]));
      if(byId.size!==attempt.question_ids.length) return json({error:"Some questions in this test are no longer available. Please contact support before starting another test."},409);
      let correct=0; const review=[];
      const safeAnswers:Record<string,number>={};
      for(const id of attempt.question_ids){
        const q:any=byId.get(id);
        const raw=answers[id];
        const candidate=Number(raw);
        const chosen=Number.isInteger(candidate)&&candidate>=0&&Array.isArray(q.options)&&candidate<q.options.length?candidate:-1;
        safeAnswers[id]=chosen;
        const isCorrect=chosen===q.correct_option;if(isCorrect)correct++;
        review.push({question_id:id,category:q.category,selected_option:chosen,correct_option:q.correct_option,is_correct:isCorrect,explanation:q.explanation});
      }
      const score=Math.round(correct/attempt.question_count*100);
      const {data:completed,error:updateError}=await db.from("aptitude_attempts").update({answers:safeAnswers,score,correct_count:correct,status:"completed",submitted_at:now}).eq("id",attempt.id).eq("user_id",user.id).eq("status","in_progress").select("id").maybeSingle();
      if(updateError) throw updateError;
      if(!completed) return json({error:"This test has already been submitted. Refresh your history to see the result."},409);
      if(attempt.access_source==="free"){
        const {error:freeError}=await db.from("aptitude_free_claims").insert({user_id:user.id,attempt_id:attempt.id});
        if(freeError&&freeError.code!=="23505") throw freeError;
      }
      const breakdown=categories.map(c=>{const list=review.filter(x=>x.category===c.id);return {category:c.id,name:c.name,total:list.length,correct:list.filter(x=>x.is_correct).length,score:list.length?Math.round(list.filter(x=>x.is_correct).length/list.length*100):null};}).filter(x=>x.total>0);
      return json({success:true,result:{attempt_id:attempt.id,score,correct_count:correct,total:attempt.question_count,wrong_count:attempt.question_count-correct,review,category_breakdown:breakdown,access_source:attempt.access_source}});
    }
    if(action==="history"){
      const {data:history,error}=await db.from("aptitude_attempts").select("id,category,question_count,score,correct_count,status,access_source,started_at,submitted_at").eq("user_id",user.id).eq("status","completed").order("submitted_at",{ascending:false}).limit(50);
      if(error) throw error;
      return json({success:true,history:history||[]});
    }
    return json({error:"Unsupported Aptitude Test action."},400);
  } catch(error) {
    console.error("careerpro-aptitude error:",error);
    return json({error:"We could not complete your Aptitude Test request. Please refresh and try again."},500);
  }
});