
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function calculateATS(data: any, jobDescription = "") {
  const experience = Array.isArray(data.experience) ? data.experience : [];
  const education = Array.isArray(data.education) ? data.education : [];
  const experienceText = experience.flatMap((x: any) => [x.role, x.company, x.dates, x.details]).filter(Boolean).join(" ");
  const educationText = education.flatMap((x: any) => [x.degree, x.school, x.year, x.eduDetails]).filter(Boolean).join(" ");
  const text = [data.name, data.title, data.summary, data.competencies, data.certifications,
    data.achievements, data.timeline, data.softSkills, experienceText, educationText]
    .filter(Boolean).join(" ").toLowerCase();
  const titleAndSummary = [data.title, data.summary, data.competencies].filter(Boolean).join(" ").toLowerCase();
  const isFresher = /\b(fresher|entry[\s-]?level|recent graduate|no work experience)\b/i.test(
    [data.summary, data.title, experienceText].filter(Boolean).join(" ")
  );
  const hasRelevantPractice = experienceText.trim().length >= 45 ||
    String(data.achievements || "").trim().length >= 25 ||
    String(data.timeline || "").trim().length >= 25;

  const checks = [
    { section: "Contact information", points: 15,
      earned: (data.name ? 5 : 0) + (data.email ? 5 : 0) + (data.phone ? 5 : 0),
      suggestion: "Add your full name, professional email and phone number." },
    { section: "Professional summary", points: 15,
      earned: data.summary && data.summary.trim().length >= 80 ? 15 : data.summary ? 8 : 0,
      suggestion: "Add a focused summary highlighting your target role, strengths and relevant experience." },
    { section: "Skills and competencies", points: 20,
      earned: data.competencies && data.competencies.trim().length >= 50 ? 20 : data.competencies ? 10 : 0,
      suggestion: "Include relevant skills and role-specific competencies supported by your experience or education." },
    { section: "Work experience", points: 25,
      earned: experience.some((x: any) => x.role && x.company && x.details) ? 25 :
        (isFresher && hasRelevantPractice ? 18 : experience.length || hasRelevantPractice ? 12 : 0),
      suggestion: isFresher
        ? "As a fresher, include internships, teaching practice, academic projects, volunteering or practical assignments where applicable."
        : "Add job titles, employer names, employment dates and clear responsibility statements." },
    { section: "Education", points: 10,
      earned: education.some((x: any) => x.degree && x.school) ? 10 : education.length ? 5 : 0,
      suggestion: "Include your qualification, institution and graduation year." },
    { section: "Achievements", points: 10,
      earned: data.achievements && data.achievements.trim().length >= 30 ? 10 :
        data.achievements ? 5 : (isFresher && (education.length || data.certifications) ? 5 : 0),
      suggestion: isFresher
        ? "Add academic awards, relevant projects, teaching demonstrations or certifications if you have them."
        : "Add genuine measurable achievements using numbers, percentages or outcomes." },
    { section: "Additional profile details", points: 5,
      earned: (data.certifications || data.softSkills || data.timeline) ? 5 : 0,
      suggestion: "Add relevant certifications, languages and additional professional details." }
  ];

  const score = checks.reduce((sum, item) => sum + item.earned, 0);
  const keywordProfiles: Array<{ name: string; terms: string[] }> = [
    { name: "Teaching & Education", terms: ["lesson planning", "classroom management", "student engagement", "curriculum", "pedagogy", "assessment", "learning outcomes", "subject knowledge", "teaching", "communication", "reading", "writing", "grammar", "literature", "student support", "differentiated instruction"] },
    { name: "Human Resources", terms: ["talent acquisition", "recruitment", "payroll", "hr operations", "employee relations", "onboarding", "statutory compliance", "performance management", "employee engagement", "workforce planning", "hr policies", "labor laws", "grievance handling", "hris", "stakeholder management"] },
    { name: "Software & IT", terms: ["software development", "javascript", "python", "sql", "apis", "testing", "debugging", "cloud", "agile", "git", "react", "data structures", "system design"] },
    { name: "Sales & Customer Service", terms: ["lead generation", "sales pipeline", "customer relationship", "crm", "negotiation", "account management", "customer retention", "revenue growth", "client servicing", "customer satisfaction"] },
    { name: "Finance & Accounting", terms: ["financial reporting", "accounts payable", "accounts receivable", "reconciliation", "gst", "taxation", "budgeting", "forecasting", "auditing", "financial analysis", "tally", "excel"] },
    { name: "Operations & Administration", terms: ["process improvement", "vendor management", "inventory", "operations management", "logistics", "documentation", "quality control", "coordination", "reporting", "scheduling"] }
  ];
  let profile = keywordProfiles.find(p =>
    (p.name === "Teaching & Education" && /teacher|teaching|education|tutor|faculty|lecturer|hindi|literature|classroom/.test(titleAndSummary)) ||
    (p.name === "Human Resources" && /\bhr\b|human resource|recruit|payroll|talent acquisition/.test(titleAndSummary)) ||
    (p.name === "Software & IT" && /software|developer|engineer|programmer|it /.test(titleAndSummary)) ||
    (p.name === "Sales & Customer Service" && /sales|customer service|business development|account manager/.test(titleAndSummary)) ||
    (p.name === "Finance & Accounting" && /accountant|finance|accounting|audit|tax/.test(titleAndSummary)) ||
    (p.name === "Operations & Administration" && /operations|administrator|logistics|supply chain/.test(titleAndSummary))
  );
  if (!profile) profile = { name: "General Professional", terms: ["communication", "teamwork", "problem solving", "planning", "time management", "adaptability", "organization", "reporting", "leadership", "collaboration", "critical thinking", "attention to detail"] };

  const stopWords = new Set(["the","and","for","with","from","that","this","are","was","were","will","you","your","our","their","they","have","has","had","not","but","all","any","can","may","must","should","who","what","when","where","how","job","role","work","years","year","experience","required","preferred","skills","ability","knowledge","candidate","responsibilities","responsible","including","such","other","about","into","over","under","than","then","also","within","across","using","use","good","strong"]);
  const jdTerms = jobDescription.trim()
    ? Array.from(new Set((jobDescription.toLowerCase().match(/[a-z][a-z+#.-]{2,}/g) || [])
      .filter((word: string) => !stopWords.has(word) && !/^\d+$/.test(word)))).slice(0, 30)
    : profile.terms;
  const matchedKeywords = jdTerms.filter(k => text.includes(k));
  const missingKeywords = jdTerms.filter(k => !text.includes(k));
  const suggestions = checks.filter(item => item.earned < item.points).map(item => item.suggestion);
  if (missingKeywords.length) suggestions.push(
    jobDescription.trim()
      ? "Review the missing job-description terms and add only those that accurately reflect your skills and experience."
      : "Consider adding relevant " + profile.name + " keywords where they genuinely match your background."
  );
  return {
    score,
    rating: score >= 85 ? "Strong" : score >= 70 ? "Good" : score >= 50 ? "Needs Improvement" : "Needs Significant Improvement",
    sections: checks.map(({ section, points, earned }) => ({ section, maximum_score: points, score: earned })),
    matched_keywords: matchedKeywords,
    missing_keywords: missingKeywords,
    keyword_profile: jobDescription.trim() ? "Job description match" : profile.name,
    suggestions,
    disclaimer: jobDescription.trim()
      ? "This is an indicative resume-readiness and keyword comparison, not a guarantee of compatibility with an employer's ATS. Add only truthful skills and experience."
      : "This is an indicative resume-readiness assessment. Keywords are selected for the detected professional area; provide a job description for vacancy-specific matching."
  };
}
Deno.serve(async (req: Request) => {

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders
    });
  }

  if (req.method !== "POST") {
    return json({
      success: false,
      error: "Method not allowed."
    }, 405);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!url || !anonKey || !serviceKey) {
      console.error("Required Supabase environment variables are missing.");

      return json({
        success: false,
        error: "Server configuration is incomplete."
      }, 500);
    }

    // AUTHENTICATE CUSTOMER
    const authorization = req.headers.get("Authorization");

    if (!authorization) {
      return json({
        success: false,
        error: "Please sign in first."
      }, 401);
    }

    const userClient = createClient(url, anonKey, {
      global: {
        headers: {
          Authorization: authorization
        }
      }
    });

    const {
      data: authData,
      error: authError
    } = await userClient.auth.getUser();

    if (authError || !authData.user) {
      console.error("Authentication failed:", authError?.message);

      return json({
        success: false,
        error: "Your login session is invalid. Please sign in again."
      }, 401);
    }

    // READ REQUEST
    let requestBody: any;

    try {
      requestBody = await req.json();
    } catch {
      return json({
        success: false,
        error: "Invalid request. Please try again."
      }, 400);
    }

    const resume_id = requestBody?.resume_id;

    if (!resume_id || typeof resume_id !== "string") {
      return json({
        success: false,
        error: "Please select a saved resume before checking its ATS score."
      }, 400);
    }

    // ADMIN CLIENT
    const admin = createClient(url, serviceKey);
    const isAdmin = authData.user.id === "e47d174d-321d-4ed6-a263-39953fd96481" || String(authData.user.email || "").toLowerCase() === "freelancersumit2344@gmail.com";

    // FIND CUSTOMER'S RESUME
    const {
      data: resume,
      error: resumeError
    } = await admin
      .from("resumes")
      .select("id, user_id, resume_data")
      .eq("id", resume_id)
      .eq("user_id", authData.user.id)
      .maybeSingle();

    if (resumeError) {
      console.error(
        "Resume database lookup failed:",
        resumeError.message
      );

      return json({
        success: false,
        error: "Resume database lookup failed.",
        details: resumeError.message
      }, 500);
    }

    if (!resume) {
      return json({
        success: false,
        error: "Resume not found for this account. Please save your resume again."
      }, 404);
    }

    if (
      !resume.resume_data ||
      typeof resume.resume_data !== "object" ||
      Array.isArray(resume.resume_data)
    ) {
      return json({
        success: false,
        error: "Resume exists, but its resume data is empty or invalid. Please open and save it again."
      }, 422);
    }

    // ENFORCE PLAN ACCESS FOR JOB DESCRIPTION MATCHING.
    const jobDescription = typeof requestBody?.job_description === "string"
      ? requestBody.job_description.trim().slice(0, 12000)
      : "";

    if (jobDescription && !isAdmin) {
      const { data: subscription, error: subscriptionError } = await userClient
        .from("careerpro_subscriptions")
        .select("plan_code, access_starts_at, access_ends_at, current_period_start, current_period_end")
        .eq("user_id", authData.user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const subscriptionStart = subscription?.access_starts_at || subscription?.current_period_start;
      const subscriptionEnd = subscription?.access_ends_at || subscription?.current_period_end;
      const subscriptionCurrentlyValid = !!subscription?.plan_code &&
        (!subscriptionStart || new Date(subscriptionStart).getTime() <= Date.now()) &&
        (!subscriptionEnd || new Date(subscriptionEnd).getTime() > Date.now());
      if (subscriptionError || !subscriptionCurrentlyValid) {
        console.error("JD matching subscription lookup failed:", subscriptionError?.message);
        return json({ success: false, error: "An active CareerPro membership is required for job description matching." }, 403);
      }

      const { data: plan, error: planError } = await userClient
        .from("careerpro_plans")
        .select("feature_limits")
        .eq("plan_code", subscription.plan_code)
        .eq("is_active", true)
        .maybeSingle();

      if (planError || plan?.feature_limits?.job_description_matching !== true) {
        return json({
          success: false,
          error: "Job Description Matching is available on the Premium plan. Upgrade to use vacancy-specific matching."
        }, 403);
      }
    }

    // CALCULATE ATS SCORE
    const result = calculateATS(resume.resume_data, jobDescription);

    // Record the completed score and atomically consume exactly one eligible entitlement.
    // This service-role RPC is safe here because the caller was authenticated above
    // and the resume was looked up with both resume_id and authenticated user_id.
    let entitlement: any = { admin_access: true, unlimited: true };
    if (!isAdmin) {
      const { data: entitlementData, error: entitlementError } = await admin.rpc(
        "record_ats_score_check",
        {
          p_user_id: authData.user.id,
          p_score: result.score,
          p_result: result
        }
      );
  
      if (entitlementError || !entitlementData?.success) {
        console.error("ATS entitlement recording failed:", entitlementError?.message || "No entitlement returned.");
        return json({
          success: false,
          error: entitlementError?.message?.includes("used") || entitlementError?.message?.includes("membership")
            ? entitlementError.message
            : "Your ATS check could not be authorised. Please check your plan or try again."
        }, 403);
      }

      entitlement = entitlementData;
    }

    // SUCCESS RESPONSE
    return json({
      success: true,
      score: result.score,
      rating: result.rating,
      sections: result.sections,
      matched_keywords: result.matched_keywords,
      missing_keywords: result.missing_keywords,
      suggestions: result.suggestions,
      disclaimer: result.disclaimer,
      usage: entitlement
    });

  } catch (error) {
    console.error("ATS score error:", error);

    return json({
      success: false,
      error: "Something went wrong while checking your resume."
    }, 500);
  }
});
