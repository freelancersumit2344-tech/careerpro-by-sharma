import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://jmqkwxufvjvxwzankldy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt';

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = id => document.getElementById(id);

let photoData = '';
let currentResumeId = new URLSearchParams(location.search).get('id');

let careerEntitlements = null;
const premiumTemplateNames = new Set(['modern', 'photo', 'sidebar', 'executive', 'executive-photo']);

async function loadCareerEntitlements() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { careerEntitlements = null; return; }
  const { data: sub, error } = await supabase.from('careerpro_subscriptions')
    .select('plan_code,status').eq('user_id', session.user.id).eq('status', 'active')
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !sub) careerEntitlements = null;
  else {
    const { data: plan } = await supabase.from('careerpro_plans')
      .select('feature_limits').eq('plan_code', sub.plan_code).eq('is_active', true).maybeSingle();
    careerEntitlements = plan?.feature_limits ? { planCode: sub.plan_code, ...plan.feature_limits } : null;
  }
  applyCareerEntitlements();
}

function applyCareerEntitlements() {
  document.querySelectorAll('.template').forEach(button => {
    const premium = premiumTemplateNames.has(button.dataset.template);
    button.disabled = premium && !['career_plus','career_pro'].includes(careerEntitlements?.planCode);
    button.title = button.disabled ? 'Available with Standard or Premium plan' : '';
    button.style.opacity = button.disabled ? '.45' : '';
  });
  const download = $('download');
  if (download) {
    const allowed = !!careerEntitlements?.pdf_word_download;
    download.disabled = !allowed;
    download.textContent = allowed ? 'Download resume · Print / Save as PDF' : 'PDF / Word download · Standard plan';
  }
}

async function consumeCareerFeature(featureCode) {
  const { data, error } = await supabase.rpc('careerpro_consume_feature', { p_feature_code: featureCode });
  if (error) throw new Error('Plan usage check is not available yet. Please try again later.');
  const result = Array.isArray(data) ? data[0] : data;
  if (!result?.allowed) throw new Error(result?.reason || 'This feature is not included in your plan.');
  return result;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function escapeHTML(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function val(id) {
  const e = $(id);
  return e ? e.value.trim() : '';
}

function addEntry(type, values = {}) {
  const exp = type === 'exp';
  const host = $(exp ? 'experienceList' : 'educationList');

  if (!host) return;

  const fields = exp
    ? [
        ['role', 'Job title', 'e.g. HR Manager'],
        ['company', 'Company', 'Company name'],
        ['dates', 'Dates', 'Jan 2023 – Present'],
        ['details', 'Responsibilities & achievements', 'Add responsibilities and measurable results']
      ]
    : [
        ['degree', 'Degree / qualification', 'e.g. B.Com'],
        ['school', 'Institution', 'College / University'],
        ['year', 'Year', '2024'],
        ['eduDetails', 'Additional details', 'Optional']
      ];

  const card = document.createElement('div');
  card.className = 'repeat-card';

  card.innerHTML =
    '<button class="remove" type="button">Remove ×</button><div class="field-grid">' +
    fields.map(([k, l, ph]) =>
      k === 'details' || k === 'eduDetails'
        ? `<label class="wide">${l}<textarea rows="3" data-key="${k}" placeholder="${ph}">${escapeHTML(values[k])}</textarea></label>`
        : `<label>${l}<input data-key="${k}" placeholder="${ph}" value="${escapeHTML(values[k])}"></label>`
    ).join('') +
    '</div>';

  card.querySelector('.remove').addEventListener('click', () => {
    card.remove();
    render();
  });

  card.querySelectorAll('input,textarea').forEach(e =>
    e.addEventListener('input', render)
  );

  host.appendChild(card);
  render();
}

function entries(id) {
  const h = $(id);

  return h
    ? [...h.querySelectorAll('.repeat-card')]
        .map(c => Object.fromEntries(
          [...c.querySelectorAll('[data-key]')]
            .map(e => [e.dataset.key, e.value.trim()])
        ))
        .filter(x => Object.values(x).some(Boolean))
    : [];
}

function setText(id, value, placeholder) {
  const e = $(id);
  if (e) e.textContent = value || placeholder || '';
}

function showSection(sectionId, fieldId) {
  const s = $(sectionId);
  if (s) s.style.display = !!val(fieldId) ? 'block' : 'none';
}

function render() {
  setText('pName', val('name'), 'Your Name');
  setText('pTitle', val('title'), 'Professional Title');

  setText(
    'pContact',
    [val('email'), val('phone'), val('location')]
      .filter(Boolean).join(' · '),
    'Email · Phone · Location'
  );

  setText('pSummary', val('summary'), 'Add your professional summary.');

  for (const [field, out, section] of [
    ['competencies', 'pCompetencies', 'competencySection'],
    ['certifications', 'pCertifications', 'certificationSection'],
    ['achievements', 'pAchievements', 'achievementSection'],
    ['timeline', 'pTimeline', 'timelineSection'],
    ['softSkills', 'pSoftSkills', 'softSkillsSection']
  ]) {
    setText(out, val(field));
    showSection(section, field);
  }

  const ex = entries('experienceList');
  const ed = entries('educationList');

  if ($('pExperience')) {
    $('pExperience').innerHTML = ex.length
      ? ex.map(x =>
          `<div class="entry"><strong>${escapeHTML(x.role)}${x.company ? ' | ' + escapeHTML(x.company) : ''}</strong><div class="meta">${escapeHTML(x.dates)}</div><p>${escapeHTML(x.details)}</p></div>`
        ).join('')
      : '<p>Add your work experience.</p>';
  }

  if ($('pEducation')) {
    $('pEducation').innerHTML = ed.length
      ? ed.map(x =>
          `<div class="entry"><strong>${escapeHTML(x.degree)}${x.school ? ' | ' + escapeHTML(x.school) : ''}</strong><div class="meta">${escapeHTML(x.year)}</div><p>${escapeHTML(x.eduDetails)}</p></div>`
        ).join('')
      : '<p>Add your education.</p>';
  }

  const photo = $('pPhoto');

  if (photo) {
    photo.src = photoData;
    photo.classList.toggle('visible', !!photoData);
  }
}

function collect() {
  return {
    resumeTitle: val('resumeTitle'),
    name: val('name'),
    title: val('title'),
    email: val('email'),
    phone: val('phone'),
    location: val('location'),
    summary: val('summary'),
    competencies: val('competencies'),
    certifications: val('certifications'),
    achievements: val('achievements'),
    timeline: val('timeline'),
    softSkills: val('softSkills'),
    experience: entries('experienceList'),
    education: entries('educationList'),
    template: document.querySelector('.template.active')?.dataset.template || 'classic',
    photo: photoData || ''
  };
}

function fill(data = {}) {
  // Restore the profile photo together with the rest of the saved resume.
  photoData = typeof data.photo === 'string' ? data.photo : '';
  for (const id of [
    'resumeTitle', 'name', 'title', 'email', 'phone', 'location',
    'summary', 'competencies', 'certifications', 'achievements',
    'timeline', 'softSkills'
  ]) {
    if ($(id)) $(id).value = data[id] || '';
  }

  $('experienceList').innerHTML = '';
  $('educationList').innerHTML = '';

  (data.experience || []).forEach(x => addEntry('exp', x));
  (data.education || []).forEach(x => addEntry('edu', x));

  const t = data.template || 'classic';

  document.querySelectorAll('.template').forEach(b =>
    b.classList.toggle('active', b.dataset.template === t)
  );

  const r = $('resume');

  ['classic', 'modern', 'photo', 'sidebar', 'executive', 'fresher', 'executive-photo']
    .forEach(n => r.classList.remove('template-' + n));

  r.classList.add('template-' + t);
  render();
}

function message(text, isError = false) {
  const e = $('saveMessage');

  if (e) {
    e.textContent = text;
    e.style.color = isError ? '#a12828' : '#17643a';
  }
}

// SAVE RESUME
async function saveResume() {
  const btn = $('saveResume');
  btn.disabled = true;

  try {
    const { data: { session }, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session) {
      message('Please sign in before saving your resume.', true);
      return;
    }

    const payload = {
      title: val('resumeTitle') ||
        (val('name') ? `${val('name')} - Resume` : 'My Resume'),
      resume_data: collect(),
      updated_at: new Date().toISOString(),
      user_id: session.user.id
    };

    let result;

    if (currentResumeId) {
      result = await supabase
        .from('resumes')
        .update(payload)
        .eq('id', currentResumeId)
        .eq('user_id', session.user.id)
        .select('id')
        .single();
    } else {
      result = await supabase
        .from('resumes')
        .insert(payload)
        .select('id')
        .single();
    }

    if (result.error) throw result.error;

    currentResumeId = result.data.id;

    message('Resume saved securely to your account.');

    history.replaceState(
      {},
      '',
      `resume-builder.html?id=${encodeURIComponent(currentResumeId)}`
    );

    await loadSavedResumes();

  } catch (e) {
    message(e.message || 'Could not save your resume.', true);
  } finally {
    btn.disabled = false;
  }
}

// LOAD SAVED RESUMES
async function loadSavedResumes() {
  const select = $('existingResume');
  if (!select) return;

  select.innerHTML = '<option value="">Loading saved resumes...</option>';

  try {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      select.innerHTML = '<option value="">Please sign in first</option>';
      return;
    }

    const { data, error } = await supabase
      .from('resumes')
      .select('id,title')
      .eq('user_id', session.user.id)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    select.innerHTML = '<option value="">Select a saved resume</option>';

    (data || []).forEach(resume => {
      const option = document.createElement('option');
      option.value = resume.id;
      option.textContent = resume.title || 'My Resume';
      select.appendChild(option);
    });

    if (!data?.length) {
      select.innerHTML = '<option value="">No saved resumes found</option>';
    }

  } catch (error) {
    select.innerHTML = '<option value="">Unable to load resumes</option>';
    console.error('Resume loading error:', error);
  }
}

// BASIC ATS CHECKER
async function checkATS() {
  const button = $('checkATS');
  const resultBox = $('atsResult');
  const upload = $('atsUpload');
  const selectedResume = $('existingResume')?.value;

  if (!button || !resultBox) return;

  if (upload?.files?.length) {
    resultBox.textContent =
      'Uploaded-file analysis is handled by CareerPro AI below. Use the AI Resume Analyzer for document uploads.';
    return;
  }

  const resumeId = selectedResume || currentResumeId;

  if (!resumeId) {
    resultBox.textContent = 'Please select a saved resume first.';
    return;
  }

  button.disabled = true;
  resultBox.textContent = 'Analysing your resume...';

  try {
    const { data: { session }, error } =
      await supabase.auth.getSession();

    if (error) throw error;
    if (!session) throw new Error('Please sign in first.');

    // Warn users when the saved resume contains only a name and designation.
    const { data: savedResume, error: resumeReadError } = await supabase
      .from('resumes')
      .select('resume_data')
      .eq('id', resumeId)
      .eq('user_id', session.user.id)
      .maybeSingle();
    if (resumeReadError) throw resumeReadError;
    if (!savedResume) throw new Error('We could not find this saved resume. Please select it again.');

    const resume = savedResume.resume_data || {};
    const hasWorkExperience = Array.isArray(resume.experience) && resume.experience.some(item =>
      ['role', 'company', 'dates', 'details'].some(key => String(item?.[key] || '').trim().length >= 3));
    const hasEducation = Array.isArray(resume.education) && resume.education.some(item =>
      ['degree', 'school', 'year', 'eduDetails'].some(key => String(item?.[key] || '').trim().length >= 3));
    const hasProfessionalSummary = String(resume.summary || '').trim().length >= 80;
    const hasSubstantialSkills = String(resume.competencies || '').trim().split(/[;,|\\n]+/).filter(item => item.trim().length >= 2).length >= 5;
    const hasResumeContent = hasWorkExperience || hasEducation || hasProfessionalSummary || hasSubstantialSkills;

    if (!hasResumeContent) {
      resultBox.innerHTML = '<h3>Complete your resume before running the ATS check</h3>' +
        '<p>Your saved CV currently contains only basic details such as your name and designation. Add your contact information, professional summary, skills, work experience and education to receive a meaningful ATS assessment.</p>' +
        '<p><strong>Your ATS score has not been used for this incomplete-resume warning.</strong></p>' +
        '<p><a href="resume-builder.html?id=' + encodeURIComponent(resumeId) + '">Return to the resume builder and complete your CV</a></p>';
      return;
    }

    const { data, error: functionError } =
      await supabase.functions.invoke('ats-score-check', {
        body: { resume_id: resumeId }
      });

    if (functionError) {
      let details = '';
      try {
        details = await functionError.context?.json?.().then(x => x.error || '');
      } catch {}

      throw new Error(details || functionError.message);
    }

    if (!data?.success) {
      throw new Error(data?.error || 'ATS analysis failed.');
    }

    resultBox.innerHTML = `
      <h3>Your ATS Readiness Score</h3>
      <h2>${Number(data.score)}/100</h2>
      <p><strong>Rating:</strong> ${escapeHTML(data.rating)}</p>
      <h4>Section-wise Analysis</h4>
      ${data.sections.map(s =>
        `<p>${escapeHTML(s.section)}: ${Number(s.score)}/${Number(s.maximum_score)}</p>`
      ).join('')}
      <h4>Matched Keywords</h4>
      <p>${data.matched_keywords.map(escapeHTML).join(', ') || 'None'}</p>
      <h4>Missing Keywords</h4>
      <p>${data.missing_keywords.map(escapeHTML).join(', ') || 'None'}</p>
      <h4>Improvement Suggestions</h4>
      <ul>${data.suggestions.map(s => `<li>${escapeHTML(s)}</li>`).join('')}</ul>
      <p>${escapeHTML(data.disclaimer)}</p>
    `;

  } catch (error) {
    resultBox.textContent = error.message || 'Unable to check ATS score.';
  } finally {
    button.disabled = false;
  }
}


function extractSection(text, headings) {
  const lines = text.split(/\\r?\\n/).map(x => x.trim()).filter(Boolean);
  const start = lines.findIndex(line => headings.some(h => new RegExp('^' + h + '
function validateDocument(file) {
  if (!file) return 'Please select a document.';

  if (file.size > MAX_FILE_SIZE) {
    return 'File must be 5 MB or smaller.';
  }

  if (!/\.(pdf|docx)$/i.test(file.name)) {
    return 'Only PDF and DOCX documents are supported.';
  }

  return null;
}

// EXTRACT PDF TEXT IN THE BROWSER
async function extractPDF(file) {
  const pdfjs = await import(
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'
  );

  // Configure the matching PDF.js worker before opening the document.
  pdfjs.GlobalWorkerOptions.workerSrc =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

  const buffer = await file.arrayBuffer();

  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false
  }).promise;

  let fullText = '';

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    const pageText = content.items
      .map(item => item.str || '')
      .join(' ');

    fullText += '\n' + pageText;
  }

  return fullText.trim();
}

// EXTRACT DOCX TEXT IN THE BROWSER
async function extractDOCX(file) {
  const mammoth = await import(
    'https://esm.sh/mammoth@1.9.0'
  );

  const buffer = await file.arrayBuffer();

  const result = await mammoth.extractRawText({
    arrayBuffer: buffer
  });

  return result.value.trim();
}

// EXTRACT DOCUMENT TEXT
async function extractDocumentText(file) {
  const validation = validateDocument(file);

  if (validation) throw new Error(validation);

  const extension = file.name.split('.').pop().toLowerCase();

  let text;

  if (extension === 'pdf') {
    text = await extractPDF(file);
  } else if (extension === 'docx') {
    text = await extractDOCX(file);
  } else {
    throw new Error('Unsupported document format.');
  }

  if (!text || text.length < 50) {
    throw new Error(
      'Could not extract enough text. Your PDF may be scanned or image-based. Please upload a text-readable PDF or DOCX.'
    );
  }

  return text;
}

// SAFE REPORT HELPERS
function renderList(items) {
  if (!Array.isArray(items) || !items.length) {
    return '<p>None identified.</p>';
  }

  return '<ul>' + items.map(item =>
    `<li>${escapeHTML(item)}</li>`
  ).join('') + '</ul>';
}

function renderAIReport(a) {
  const summary = a.summary_improvement || {};
  const keyword = a.keyword_analysis || {};

  const experience = Array.isArray(a.experience_improvements)
    ? a.experience_improvements
    : [];

  const experienceHTML = experience.length
    ? experience.map(item => `
        <div style="padding:12px;margin:10px 0;background:#fff;border-radius:8px">
          <p><strong>Current issue:</strong> ${escapeHTML(item.current_bullet_issue)}</p>
          <p><strong>Suggested improvement:</strong> ${escapeHTML(item.suggested_bullet)}</p>
          <p><strong>Information to confirm:</strong></p>
          ${renderList(item.facts_to_confirm)}
        </div>
      `).join('')
    : '<p>No specific experience rewrites returned.</p>';

  return `
    <h3>CareerPro AI Resume Analysis</h3>

    <div class="ai-score-grid">
      <div class="ai-score-card">
        <strong>${Number(a.ats_score)}/100</strong>
        ATS Readiness
      </div>
      <div class="ai-score-card">
        <strong>${Number(a.job_match_score)}/100</strong>
        Job Match
      </div>
    </div>

    <h4>Overall Assessment</h4>
    <p>${escapeHTML(a.overall_assessment)}</p>

    <h4>Matched Skills</h4>
    ${renderList(a.matched_skills)}

    <h4>Missing Skills</h4>
    ${renderList(a.missing_skills)}

    <h4>Weakly Evidenced Skills</h4>
    ${renderList(a.weakly_evidenced_skills)}

    <h4>Matched Keywords</h4>
    ${renderList(keyword.matched)}

    <h4>Missing Keywords</h4>
    ${renderList(keyword.missing)}

    <h4>Professional Summary – Current Issues</h4>
    ${renderList(summary.current_issues)}

    <h4>Suggested Professional Summary</h4>
    <p>${escapeHTML(summary.suggested_summary)}</p>

    <h4>Facts to Confirm</h4>
    ${renderList(summary.facts_to_confirm)}

    <h4>Experience Improvements</h4>
    ${experienceHTML}

    <h4>Formatting Recommendations</h4>
    ${renderList(a.formatting_recommendations)}

    <h4>Grammar Recommendations</h4>
    ${renderList(a.grammar_recommendations)}

    <h4>Top Priority Actions</h4>
    ${renderList(a.priority_actions)}

    <h4>Recruiter Feedback</h4>
    <p>${escapeHTML(a.recruiter_feedback)}</p>

    <h4>Analysis Limitations</h4>
    ${renderList(a.limitations)}
  `;
}

// RUN CAREERPRO AI ANALYSIS
async function runAIAnalysis() {
  const button = $('runAIAnalysis');
  const resultBox = $('aiAnalysisResult');

  if (!button || !resultBox) return;

  const resumeFile = $('aiResumeUpload')?.files?.[0];
  const jdFile = $('aiJdUpload')?.files?.[0];
  const jdTextInput = val('aiJdText');
  const consent = $('aiConsent')?.checked;

  if (!consent) {
    resultBox.textContent =
      'Please read and accept the AI processing consent before continuing.';
    return;
  }

  if (!resumeFile) {
    resultBox.textContent = 'Please upload your resume.';
    return;
  }

  if (!jdFile && !jdTextInput) {
    resultBox.textContent =
      'Please upload a job description or paste its text.';
    return;
  }

  if (jdFile && jdTextInput) {
    resultBox.textContent =
      'Please either upload the job description or paste its text, not both.';
    return;
  }

  button.disabled = true;
  resultBox.textContent =
    'Extracting documents and preparing your AI analysis. Please wait...';

  try {
    const { data: { session }, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session) {
      throw new Error('Please sign in to use CareerPro AI.');
    }

    await consumeCareerFeature('advanced_ai');

    resultBox.textContent = 'Extracting resume text...';

    const resumeText = await extractDocumentText(resumeFile);

    let jobDescription = jdTextInput;

    if (jdFile) {
      resultBox.textContent = 'Extracting job description...';
      jobDescription = await extractDocumentText(jdFile);
    }

    if (jobDescription.length < 50) {
      throw new Error('Please provide a more complete job description.');
    }

    if (jobDescription.length > 12000) {
      throw new Error('Job description is too long. Maximum 12,000 characters.');
    }

    if (resumeText.length > 20000) {
      throw new Error('Resume text is too long. Maximum 20,000 characters.');
    }

    resultBox.textContent =
      'Sending the extracted resume and job-description text to the AI service...';

    const { data, error: functionError } =
      await supabase.functions.invoke('careerpro-ai-analysis', {
        body: {
          resume_text: resumeText,
          job_description: jobDescription,
          consent_to_ai_processing: true
        }
      });

    if (functionError) {
      let detail = '';

      try {
        const response = functionError.context;
        if (response?.json) {
          const errorData = await response.json();
          detail = errorData.error || '';
        }
      } catch {}

      throw new Error(detail || functionError.message);
    }

    if (!data?.success || !data.analysis) {
      throw new Error(data?.error || 'AI analysis could not be completed.');
    }

    resultBox.innerHTML = renderAIReport(data.analysis);

    // Add a visible privacy notice.
    const privacyNote = document.createElement('p');
    privacyNote.className = 'ai-help';
    privacyNote.textContent =
      'Privacy notice: the extracted text from your resume and job description was sent to the configured AI service for analysis. This browser code does not redact personal details. Avoid uploading information you do not want processed, and review the site privacy policy.';
    resultBox.appendChild(privacyNote);

  } catch (error) {
    console.error('CareerPro AI error:', error);

    resultBox.textContent =
      error.message || 'Unable to complete AI analysis. Please try again.';
  } finally {
    button.disabled = false;
  }
}


// CAREERPRO RAZORPAY CHECKOUT
// The server creates the order and verifies the payment signature.
// Never place the Razorpay secret key in this browser file.
function paymentMessage(text, isError = false) {
  const box = $('paymentMessage');
  if (!box) {
    console.log(text);
    return;
  }
  box.textContent = text;
  box.style.color = isError ? '#a12828' : '#17643a';
}

async function startCareerProPayment(planCode) {
  const plans = {
    career_plus: { label: 'Career Plus' },
    career_pro: { label: 'Career Pro' }
  };
  const plan = plans[planCode];

  if (!plan) {
    paymentMessage('Invalid plan selected.', true);
    return;
  }

  const plusButton = $('buyCareerPlus');
  const proButton = $('buyCareerPro');
  [plusButton, proButton].filter(Boolean).forEach(button => {
    button.disabled = true;
  });

  paymentMessage('Checking your account and creating a secure payment order...');

  try {
    if (!window.Razorpay) {
      throw new Error('Razorpay Checkout did not load. Refresh the page and try again.');
    }

    const { data: { session }, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;
    if (!session) {
      throw new Error('Please sign in before purchasing a CareerPro plan.');
    }

    const { data: orderData, error: orderError } =
      await supabase.functions.invoke('careerpro-razorpay', {
        body: {
          action: 'create-order',
          plan_code: planCode
        }
      });

    if (orderError) {
      let detail = '';
      try {
        const response = orderError.context;
        if (response?.json) {
          const body = await response.json();
          detail = body.error || body.message || '';
        }
      } catch {}
      throw new Error(detail || orderError.message || 'Could not create payment order.');
    }

    if (!orderData?.success) {
      throw new Error(orderData?.error || 'The server could not create your payment order.');
    }

    const orderId = orderData.order_id || orderData.id || orderData.order?.id;
    const keyId = orderData.key_id || orderData.razorpay_key_id;
    const amount = orderData.amount ?? orderData.order?.amount;
    const currency = orderData.currency || orderData.order?.currency || 'INR';

    if (!orderId || !keyId || !amount) {
      throw new Error('The payment server response is incomplete. Please check the Edge Function response fields.');
    }

    const checkout = new Razorpay({
      key: keyId,
      order_id: orderId,
      amount: amount,
      currency: currency,
      name: 'CareerPro by Sharma',
      description: plan.label,
      image: 'https://freelancersumit2344-tech.github.io/careerpro-by-sharma/',
      prefill: {
        email: session.user.email || ''
      },
      notes: {
        plan_code: planCode
      },
      theme: {
        color: '#102a56'
      },
      handler: async function (response) {
        paymentMessage('Payment received. Verifying securely with the payment server...');

        try {
          const { data: verifyData, error: verifyError } =
            await supabase.functions.invoke('careerpro-razorpay', {
              body: {
                action: 'verify-payment',
                plan_code: planCode,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              }
            });

          if (verifyError) {
            let detail = '';
            try {
              const responseBody = verifyError.context;
              if (responseBody?.json) {
                const body = await responseBody.json();
                detail = body.error || body.message || '';
              }
            } catch {}
            throw new Error(detail || verifyError.message || 'Payment verification failed.');
          }

          if (!verifyData?.success || verifyData?.verified === false) {
            throw new Error(verifyData?.error || 'Payment could not be verified. Please contact support with your payment ID.');
          }

          paymentMessage(
            `${plan.label} payment verified successfully. Payment ID: ${response.razorpay_payment_id}.`
          );
        } catch (verificationError) {
          console.error('CareerPro payment verification error:', verificationError);
          paymentMessage(
            `Payment was submitted but could not be verified on this page. Do not pay again yet. Payment ID: ${response.razorpay_payment_id}. Please contact support.`,
            true
          );
        }
      },
      modal: {
        ondismiss: function () {
          paymentMessage('Checkout was closed. No successful payment was confirmed.');
        }
      }
    });

    checkout.on('payment.failed', function (response) {
      const reason = response?.error?.description || 'Payment was not completed.';
      paymentMessage(reason, true);
    });

    checkout.open();

  } catch (error) {
    console.error('CareerPro checkout error:', error);
    paymentMessage(error.message || 'Unable to start checkout. Please try again.', true);
  } finally {
    [plusButton, proButton].filter(Boolean).forEach(button => {
      button.disabled = false;
    });
  }
}


// PAGE INITIALIZATION
document.addEventListener('DOMContentLoaded', async () => {

  [
    'resumeTitle', 'name', 'title', 'email', 'phone', 'location',
    'summary', 'competencies', 'certifications', 'achievements',
    'timeline', 'softSkills'
  ].forEach(id =>
    $(id)?.addEventListener('input', render)
  );

  // PROFILE PHOTO
  $('photo')?.addEventListener('change', e => {
    const f = e.target.files?.[0];

    if (!f) {
      photoData = '';
      render();
      return;
    }

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
      f.size > MAX_FILE_SIZE
    ) {
      alert('Choose a JPG, PNG or WebP image under 5 MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      photoData = reader.result;
      render();
    };

    reader.readAsDataURL(f);
  });

  $('addExperience')?.addEventListener('click', () => addEntry('exp'));
  $('addEducation')?.addEventListener('click', () => addEntry('edu'));

  // TEMPLATES
  document.querySelectorAll('.template').forEach(b =>
    b.addEventListener('click', () => {
      if (b.disabled) {
        alert('This template is available with Standard and Premium plans.');
        return;
      }
      document.querySelectorAll('.template').forEach(x =>
        x.classList.remove('active')
      );

      b.classList.add('active');

      const r = $('resume');

      ['classic', 'modern', 'photo', 'sidebar', 'executive', 'fresher', 'executive-photo']
        .forEach(n => r.classList.remove('template-' + n));

      r.classList.add('template-' + b.dataset.template);
    })
  );

  // RAZORPAY PLAN BUTTONS
  $('buyCareerPlus')?.addEventListener('click', () =>
    startCareerProPayment('career_plus')
  );
  $('buyCareerPro')?.addEventListener('click', () =>
    startCareerProPayment('career_pro')
  );

  // BUTTONS
  $('download')?.addEventListener('click', () => {
    if (!careerEntitlements?.pdf_word_download) {
      alert('PDF and Word downloads are available on Standard and Premium plans. Please upgrade from the pricing page.');
      return;
    }
    window.print();
  });

  $('importResumeButton')?.addEventListener('click', importResumeIntoFields);

  $('saveResume')?.addEventListener('click', saveResume);
  $('checkATS')?.addEventListener('click', checkATS);
  $('runAIAnalysis')?.addEventListener('click', runAIAnalysis);

  // BASIC ATS UPLOAD VALIDATION
  $('atsUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateDocument(file);

    if (error) {
      alert(error);
      e.target.value = '';
    }
  });

  // AI RESUME UPLOAD VALIDATION
  $('aiResumeUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateDocument(file);

    if (error) {
      alert(error);
      e.target.value = '';
    }
  });

  // AI JOB DESCRIPTION UPLOAD VALIDATION
  $('aiJdUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateDocument(file);

    if (error) {
      alert(error);
      e.target.value = '';
    } else if (val('aiJdText')) {
      $('aiJdText').value = '';
    }
  });

  $('aiJdText')?.addEventListener('input', () => {
    if (val('aiJdText') && $('aiJdUpload')) {
      $('aiJdUpload').value = '';
    }
  });

  if ($('year')) {
    $('year').textContent = new Date().getFullYear();
  }

  render();

  // LOAD RESUME FROM URL
  if (currentResumeId) {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      message('Sign in to open this saved resume.', true);
    } else {
      const { data, error } = await supabase
        .from('resumes')
        .select('title,resume_data')
        .eq('id', currentResumeId)
        .eq('user_id', session.user.id)
        .single();

      if (error) {
        message(error.message, true);
      } else {
        if ($('resumeTitle')) {
          $('resumeTitle').value = data.title || '';
        }

        fill(data.resume_data || {});
      }
    }
  }

  const { data: { session } } = await supabase.auth.getSession();

  if (session) {
    message(`Signed in as ${session.user.email}. You can save this resume to your account.`);
  }

  await loadCareerEntitlements();
  await loadSavedResumes();
});, 'i').test(line.replace(/[:：]$/, ''))));
  if (start < 0) return '';
  const stop = /^(professional summary|summary|profile|career objective|objective|skills|technical skills|core competencies|key skills|work experience|professional experience|employment history|experience|education|academic qualifications|qualifications|certifications|licenses|achievements|awards|projects|personal details|contact)$/i;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (stop.test(lines[i].replace(/[:：]$/, ''))) break;
    out.push(lines[i]);
  }
  return out.join('\\n').trim();
}

function parseResumeTextIntoBuilder(text) {
  const clean = text.replace(/\\u00a0/g, ' ').replace(/[ \\t]+/g, ' ').trim();
  const lines = clean.split(/\\r?\\n/).map(x => x.trim()).filter(Boolean);
  const email = clean.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/i)?.[0] || '';
  const phone = clean.match(/(?:\\+?\\d[\\d ()-]{7,}\\d)/)?.[0]?.trim() || '';
  const name = lines.find(line => line.length >= 3 && line.length <= 55 && !/@|\\d{5,}|resume|curriculum vitae/i.test(line)) || '';
  const title = lines.find(line => /\\b(manager|engineer|developer|analyst|consultant|executive|specialist|recruiter|designer| accountant|teacher|director|lead)\\b/i.test(line)) || '';
  const summary = extractSection(clean, ['professional summary','summary','profile summary','career summary','career objective','objective','profile']);
  const skills = extractSection(clean, ['skills','technical skills','core competencies','key skills','areas of expertise']);
  const experience = extractSection(clean, ['work experience','professional experience','employment history','work history','experience']);
  const education = extractSection(clean, ['education','educational qualifications','academic qualifications','qualifications']);
  const certifications = extractSection(clean, ['certifications','certificates','licenses']);
  const achievements = extractSection(clean, ['achievements','awards','accomplishments']);
  const locationMatch = clean.match(/(?:location|address)\\s*[:|-]\\s*([^\\n]+)/i);
  return { name, title, email, phone, location: locationMatch?.[1]?.trim() || '',
    summary, competencies: skills, certifications, achievements,
    experienceText: experience, educationText: education, rawText: clean };
}

async function importResumeIntoFields() {
  const file = $('importResumeFile')?.files?.[0];
  const status = $('importResumeStatus');
  const button = $('importResumeButton');
  if (!file || !status || !button) {
    if (status) status.textContent = 'Please choose a PDF or DOCX resume first.';
    return;
  }
  const validation = validateDocument(file);
  if (validation) { status.textContent = validation; return; }
  button.disabled = true;
  status.textContent = 'Reading your resume and identifying its sections...';
  try {
    const text = await extractDocumentText(file);
    const parsed = parseResumeTextIntoBuilder(text);
    const setIfPresent = (id, value) => { if (value && $(id)) $(id).value = value; };
    setIfPresent('name', parsed.name);
    setIfPresent('title', parsed.title);
    setIfPresent('email', parsed.email);
    setIfPresent('phone', parsed.phone);
    setIfPresent('location', parsed.location);
    setIfPresent('summary', parsed.summary);
    setIfPresent('competencies', parsed.competencies);
    setIfPresent('certifications', parsed.certifications);
    setIfPresent('achievements', parsed.achievements);
    if (parsed.experienceText) {
      $('experienceList').innerHTML = '';
      addEntry('exp', { role: parsed.title, details: parsed.experienceText });
    }
    if (parsed.educationText) {
      $('educationList').innerHTML = '';
      addEntry('edu', { eduDetails: parsed.educationText });
    }
    if (!parsed.summary && !parsed.competencies && !parsed.experienceText && !parsed.educationText) {
      status.textContent = 'We extracted the document text, but could not confidently identify its sections. Please copy the relevant details into the fields manually.';
    } else {
      status.textContent = 'Resume details imported into the fields. Please review every field, correct any extraction errors and complete missing information before saving.';
    }
    render();
  } catch (error) {
    status.textContent = error.message || 'Could not read this resume. Please try a text-readable PDF or DOCX.';
  } finally {
    button.disabled = false;
  }
}

// VALIDATE UPLOADS
function validateDocument(file) {
  if (!file) return 'Please select a document.';

  if (file.size > MAX_FILE_SIZE) {
    return 'File must be 5 MB or smaller.';
  }

  if (!/\.(pdf|docx)$/i.test(file.name)) {
    return 'Only PDF and DOCX documents are supported.';
  }

  return null;
}

// EXTRACT PDF TEXT IN THE BROWSER
async function extractPDF(file) {
  const pdfjs = await import(
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'
  );

  // Configure the matching PDF.js worker before opening the document.
  pdfjs.GlobalWorkerOptions.workerSrc =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

  const buffer = await file.arrayBuffer();

  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false
  }).promise;

  let fullText = '';

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    const pageText = content.items
      .map(item => item.str || '')
      .join(' ');

    fullText += '\n' + pageText;
  }

  return fullText.trim();
}

// EXTRACT DOCX TEXT IN THE BROWSER
async function extractDOCX(file) {
  const mammoth = await import(
    'https://esm.sh/mammoth@1.9.0'
  );

  const buffer = await file.arrayBuffer();

  const result = await mammoth.extractRawText({
    arrayBuffer: buffer
  });

  return result.value.trim();
}

// EXTRACT DOCUMENT TEXT
async function extractDocumentText(file) {
  const validation = validateDocument(file);

  if (validation) throw new Error(validation);

  const extension = file.name.split('.').pop().toLowerCase();

  let text;

  if (extension === 'pdf') {
    text = await extractPDF(file);
  } else if (extension === 'docx') {
    text = await extractDOCX(file);
  } else {
    throw new Error('Unsupported document format.');
  }

  if (!text || text.length < 50) {
    throw new Error(
      'Could not extract enough text. Your PDF may be scanned or image-based. Please upload a text-readable PDF or DOCX.'
    );
  }

  return text;
}

// SAFE REPORT HELPERS
function renderList(items) {
  if (!Array.isArray(items) || !items.length) {
    return '<p>None identified.</p>';
  }

  return '<ul>' + items.map(item =>
    `<li>${escapeHTML(item)}</li>`
  ).join('') + '</ul>';
}

function renderAIReport(a) {
  const summary = a.summary_improvement || {};
  const keyword = a.keyword_analysis || {};

  const experience = Array.isArray(a.experience_improvements)
    ? a.experience_improvements
    : [];

  const experienceHTML = experience.length
    ? experience.map(item => `
        <div style="padding:12px;margin:10px 0;background:#fff;border-radius:8px">
          <p><strong>Current issue:</strong> ${escapeHTML(item.current_bullet_issue)}</p>
          <p><strong>Suggested improvement:</strong> ${escapeHTML(item.suggested_bullet)}</p>
          <p><strong>Information to confirm:</strong></p>
          ${renderList(item.facts_to_confirm)}
        </div>
      `).join('')
    : '<p>No specific experience rewrites returned.</p>';

  return `
    <h3>CareerPro AI Resume Analysis</h3>

    <div class="ai-score-grid">
      <div class="ai-score-card">
        <strong>${Number(a.ats_score)}/100</strong>
        ATS Readiness
      </div>
      <div class="ai-score-card">
        <strong>${Number(a.job_match_score)}/100</strong>
        Job Match
      </div>
    </div>

    <h4>Overall Assessment</h4>
    <p>${escapeHTML(a.overall_assessment)}</p>

    <h4>Matched Skills</h4>
    ${renderList(a.matched_skills)}

    <h4>Missing Skills</h4>
    ${renderList(a.missing_skills)}

    <h4>Weakly Evidenced Skills</h4>
    ${renderList(a.weakly_evidenced_skills)}

    <h4>Matched Keywords</h4>
    ${renderList(keyword.matched)}

    <h4>Missing Keywords</h4>
    ${renderList(keyword.missing)}

    <h4>Professional Summary – Current Issues</h4>
    ${renderList(summary.current_issues)}

    <h4>Suggested Professional Summary</h4>
    <p>${escapeHTML(summary.suggested_summary)}</p>

    <h4>Facts to Confirm</h4>
    ${renderList(summary.facts_to_confirm)}

    <h4>Experience Improvements</h4>
    ${experienceHTML}

    <h4>Formatting Recommendations</h4>
    ${renderList(a.formatting_recommendations)}

    <h4>Grammar Recommendations</h4>
    ${renderList(a.grammar_recommendations)}

    <h4>Top Priority Actions</h4>
    ${renderList(a.priority_actions)}

    <h4>Recruiter Feedback</h4>
    <p>${escapeHTML(a.recruiter_feedback)}</p>

    <h4>Analysis Limitations</h4>
    ${renderList(a.limitations)}
  `;
}

// RUN CAREERPRO AI ANALYSIS
async function runAIAnalysis() {
  const button = $('runAIAnalysis');
  const resultBox = $('aiAnalysisResult');

  if (!button || !resultBox) return;

  const resumeFile = $('aiResumeUpload')?.files?.[0];
  const jdFile = $('aiJdUpload')?.files?.[0];
  const jdTextInput = val('aiJdText');
  const consent = $('aiConsent')?.checked;

  if (!consent) {
    resultBox.textContent =
      'Please read and accept the AI processing consent before continuing.';
    return;
  }

  if (!resumeFile) {
    resultBox.textContent = 'Please upload your resume.';
    return;
  }

  if (!jdFile && !jdTextInput) {
    resultBox.textContent =
      'Please upload a job description or paste its text.';
    return;
  }

  if (jdFile && jdTextInput) {
    resultBox.textContent =
      'Please either upload the job description or paste its text, not both.';
    return;
  }

  button.disabled = true;
  resultBox.textContent =
    'Extracting documents and preparing your AI analysis. Please wait...';

  try {
    const { data: { session }, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session) {
      throw new Error('Please sign in to use CareerPro AI.');
    }

    await consumeCareerFeature('advanced_ai');

    resultBox.textContent = 'Extracting resume text...';

    const resumeText = await extractDocumentText(resumeFile);

    let jobDescription = jdTextInput;

    if (jdFile) {
      resultBox.textContent = 'Extracting job description...';
      jobDescription = await extractDocumentText(jdFile);
    }

    if (jobDescription.length < 50) {
      throw new Error('Please provide a more complete job description.');
    }

    if (jobDescription.length > 12000) {
      throw new Error('Job description is too long. Maximum 12,000 characters.');
    }

    if (resumeText.length > 20000) {
      throw new Error('Resume text is too long. Maximum 20,000 characters.');
    }

    resultBox.textContent =
      'Sending the extracted resume and job-description text to the AI service...';

    const { data, error: functionError } =
      await supabase.functions.invoke('careerpro-ai-analysis', {
        body: {
          resume_text: resumeText,
          job_description: jobDescription,
          consent_to_ai_processing: true
        }
      });

    if (functionError) {
      let detail = '';

      try {
        const response = functionError.context;
        if (response?.json) {
          const errorData = await response.json();
          detail = errorData.error || '';
        }
      } catch {}

      throw new Error(detail || functionError.message);
    }

    if (!data?.success || !data.analysis) {
      throw new Error(data?.error || 'AI analysis could not be completed.');
    }

    resultBox.innerHTML = renderAIReport(data.analysis);

    // Add a visible privacy notice.
    const privacyNote = document.createElement('p');
    privacyNote.className = 'ai-help';
    privacyNote.textContent =
      'Privacy notice: the extracted text from your resume and job description was sent to the configured AI service for analysis. This browser code does not redact personal details. Avoid uploading information you do not want processed, and review the site privacy policy.';
    resultBox.appendChild(privacyNote);

  } catch (error) {
    console.error('CareerPro AI error:', error);

    resultBox.textContent =
      error.message || 'Unable to complete AI analysis. Please try again.';
  } finally {
    button.disabled = false;
  }
}


// CAREERPRO RAZORPAY CHECKOUT
// The server creates the order and verifies the payment signature.
// Never place the Razorpay secret key in this browser file.
function paymentMessage(text, isError = false) {
  const box = $('paymentMessage');
  if (!box) {
    console.log(text);
    return;
  }
  box.textContent = text;
  box.style.color = isError ? '#a12828' : '#17643a';
}

async function startCareerProPayment(planCode) {
  const plans = {
    career_plus: { label: 'Career Plus' },
    career_pro: { label: 'Career Pro' }
  };
  const plan = plans[planCode];

  if (!plan) {
    paymentMessage('Invalid plan selected.', true);
    return;
  }

  const plusButton = $('buyCareerPlus');
  const proButton = $('buyCareerPro');
  [plusButton, proButton].filter(Boolean).forEach(button => {
    button.disabled = true;
  });

  paymentMessage('Checking your account and creating a secure payment order...');

  try {
    if (!window.Razorpay) {
      throw new Error('Razorpay Checkout did not load. Refresh the page and try again.');
    }

    const { data: { session }, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;
    if (!session) {
      throw new Error('Please sign in before purchasing a CareerPro plan.');
    }

    const { data: orderData, error: orderError } =
      await supabase.functions.invoke('careerpro-razorpay', {
        body: {
          action: 'create-order',
          plan_code: planCode
        }
      });

    if (orderError) {
      let detail = '';
      try {
        const response = orderError.context;
        if (response?.json) {
          const body = await response.json();
          detail = body.error || body.message || '';
        }
      } catch {}
      throw new Error(detail || orderError.message || 'Could not create payment order.');
    }

    if (!orderData?.success) {
      throw new Error(orderData?.error || 'The server could not create your payment order.');
    }

    const orderId = orderData.order_id || orderData.id || orderData.order?.id;
    const keyId = orderData.key_id || orderData.razorpay_key_id;
    const amount = orderData.amount ?? orderData.order?.amount;
    const currency = orderData.currency || orderData.order?.currency || 'INR';

    if (!orderId || !keyId || !amount) {
      throw new Error('The payment server response is incomplete. Please check the Edge Function response fields.');
    }

    const checkout = new Razorpay({
      key: keyId,
      order_id: orderId,
      amount: amount,
      currency: currency,
      name: 'CareerPro by Sharma',
      description: plan.label,
      image: 'https://freelancersumit2344-tech.github.io/careerpro-by-sharma/',
      prefill: {
        email: session.user.email || ''
      },
      notes: {
        plan_code: planCode
      },
      theme: {
        color: '#102a56'
      },
      handler: async function (response) {
        paymentMessage('Payment received. Verifying securely with the payment server...');

        try {
          const { data: verifyData, error: verifyError } =
            await supabase.functions.invoke('careerpro-razorpay', {
              body: {
                action: 'verify-payment',
                plan_code: planCode,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              }
            });

          if (verifyError) {
            let detail = '';
            try {
              const responseBody = verifyError.context;
              if (responseBody?.json) {
                const body = await responseBody.json();
                detail = body.error || body.message || '';
              }
            } catch {}
            throw new Error(detail || verifyError.message || 'Payment verification failed.');
          }

          if (!verifyData?.success || verifyData?.verified === false) {
            throw new Error(verifyData?.error || 'Payment could not be verified. Please contact support with your payment ID.');
          }

          paymentMessage(
            `${plan.label} payment verified successfully. Payment ID: ${response.razorpay_payment_id}.`
          );
        } catch (verificationError) {
          console.error('CareerPro payment verification error:', verificationError);
          paymentMessage(
            `Payment was submitted but could not be verified on this page. Do not pay again yet. Payment ID: ${response.razorpay_payment_id}. Please contact support.`,
            true
          );
        }
      },
      modal: {
        ondismiss: function () {
          paymentMessage('Checkout was closed. No successful payment was confirmed.');
        }
      }
    });

    checkout.on('payment.failed', function (response) {
      const reason = response?.error?.description || 'Payment was not completed.';
      paymentMessage(reason, true);
    });

    checkout.open();

  } catch (error) {
    console.error('CareerPro checkout error:', error);
    paymentMessage(error.message || 'Unable to start checkout. Please try again.', true);
  } finally {
    [plusButton, proButton].filter(Boolean).forEach(button => {
      button.disabled = false;
    });
  }
}


// PAGE INITIALIZATION
document.addEventListener('DOMContentLoaded', async () => {

  [
    'resumeTitle', 'name', 'title', 'email', 'phone', 'location',
    'summary', 'competencies', 'certifications', 'achievements',
    'timeline', 'softSkills'
  ].forEach(id =>
    $(id)?.addEventListener('input', render)
  );

  // PROFILE PHOTO
  $('photo')?.addEventListener('change', e => {
    const f = e.target.files?.[0];

    if (!f) {
      photoData = '';
      render();
      return;
    }

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
      f.size > MAX_FILE_SIZE
    ) {
      alert('Choose a JPG, PNG or WebP image under 5 MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      photoData = reader.result;
      render();
    };

    reader.readAsDataURL(f);
  });

  $('addExperience')?.addEventListener('click', () => addEntry('exp'));
  $('addEducation')?.addEventListener('click', () => addEntry('edu'));

  // TEMPLATES
  document.querySelectorAll('.template').forEach(b =>
    b.addEventListener('click', () => {
      if (b.disabled) {
        alert('This template is available with Standard and Premium plans.');
        return;
      }
      document.querySelectorAll('.template').forEach(x =>
        x.classList.remove('active')
      );

      b.classList.add('active');

      const r = $('resume');

      ['classic', 'modern', 'photo', 'sidebar', 'executive', 'fresher', 'executive-photo']
        .forEach(n => r.classList.remove('template-' + n));

      r.classList.add('template-' + b.dataset.template);
    })
  );

  // RAZORPAY PLAN BUTTONS
  $('buyCareerPlus')?.addEventListener('click', () =>
    startCareerProPayment('career_plus')
  );
  $('buyCareerPro')?.addEventListener('click', () =>
    startCareerProPayment('career_pro')
  );

  // BUTTONS
  $('download')?.addEventListener('click', () => {
    if (!careerEntitlements?.pdf_word_download) {
      alert('PDF and Word downloads are available on Standard and Premium plans. Please upgrade from the pricing page.');
      return;
    }
    window.print();
  });

  $('saveResume')?.addEventListener('click', saveResume);
  $('checkATS')?.addEventListener('click', checkATS);
  $('runAIAnalysis')?.addEventListener('click', runAIAnalysis);

  // BASIC ATS UPLOAD VALIDATION
  $('atsUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateDocument(file);

    if (error) {
      alert(error);
      e.target.value = '';
    }
  });

  // AI RESUME UPLOAD VALIDATION
  $('aiResumeUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateDocument(file);

    if (error) {
      alert(error);
      e.target.value = '';
    }
  });

  // AI JOB DESCRIPTION UPLOAD VALIDATION
  $('aiJdUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateDocument(file);

    if (error) {
      alert(error);
      e.target.value = '';
    } else if (val('aiJdText')) {
      $('aiJdText').value = '';
    }
  });

  $('aiJdText')?.addEventListener('input', () => {
    if (val('aiJdText') && $('aiJdUpload')) {
      $('aiJdUpload').value = '';
    }
  });

  if ($('year')) {
    $('year').textContent = new Date().getFullYear();
  }

  render();

  // LOAD RESUME FROM URL
  if (currentResumeId) {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      message('Sign in to open this saved resume.', true);
    } else {
      const { data, error } = await supabase
        .from('resumes')
        .select('title,resume_data')
        .eq('id', currentResumeId)
        .eq('user_id', session.user.id)
        .single();

      if (error) {
        message(error.message, true);
      } else {
        if ($('resumeTitle')) {
          $('resumeTitle').value = data.title || '';
        }

        fill(data.resume_data || {});
      }
    }
  }

  const { data: { session } } = await supabase.auth.getSession();

  if (session) {
    message(`Signed in as ${session.user.email}. You can save this resume to your account.`);
  }

  await loadCareerEntitlements();
  await loadSavedResumes();
});