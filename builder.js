import { supabase } from './supabase-client.js';
const $ = id => document.getElementById(id);

let photoData = '';
let timelineLogos = [];
let pdfjsLib = null;
let currentResumeId = new URLSearchParams(location.search).get('id');

let careerEntitlements = null;
// Free downloads are enabled only for the verified CareerPro owner/admin account.
const FREE_DOWNLOAD_ADMIN_USER_IDS = new Set(['e47d174d-321d-4ed6-a263-39953fd96481']);
const FREE_DOWNLOAD_ADMIN_EMAILS = new Set(['freelancersumit2344@gmail.com']);
let isFreeDownloadAdmin = false;
let selectedAccentColor = '#1d4d85';
const defaultAccentColor = '#1d4d85';
function applyAccentColor(color, updatePicker = true) {
  const safe = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : defaultAccentColor;
  selectedAccentColor = safe;
  const resume = $('resume');
  if (resume) {
    resume.style.setProperty('--customer-accent', safe);
    resume.querySelectorAll('.resume-section h3').forEach(el => { el.style.color = safe; el.style.borderColor = safe + '55'; });
    const header = resume.querySelector('.resume-header');
    if (header) header.style.borderBottomColor = safe;
    resume.querySelectorAll('.entry strong').forEach(el => el.style.color = safe);
    if (resume.classList.contains('template-modern') || resume.classList.contains('template-executive-teal')) {
      if (header) header.style.backgroundColor = safe;
    }
  }
  if (updatePicker) {
    const picker = $('customAccentColor'); if (picker) picker.value = safe;
    document.querySelectorAll('[data-accent-color]').forEach(btn => btn.classList.toggle('active', btn.dataset.accentColor.toLowerCase() === safe.toLowerCase()));
  }
}
const templateTier = {
  // Keep a useful set of selectable designs available on the free tier.
  classic: 0, executive: 0, fresher: 0, minimal: 0, compact: 0,
  graduate: 1,
  modern: 2, photo: 2, sidebar: 2, tech: 2,
  'executive-photo': 3, creative: 3, elegant: 3, bold: 3, 'executive-teal': 3
};
const planTier = code => {
  if (!code) return 0;
  if (code.startsWith('starter_')) return 1;
  if (code.startsWith('professional_') || code === 'career_plus') return 2;
  if (code.startsWith('premium_') || code === 'career_pro') return 3;
  return 0;
};

async function loadCareerEntitlements() {
  const { data: { session } } = await supabase.auth.getSession();
  isFreeDownloadAdmin = !!session?.user && (
    FREE_DOWNLOAD_ADMIN_USER_IDS.has(session.user.id) ||
    FREE_DOWNLOAD_ADMIN_EMAILS.has(String(session.user.email || '').trim().toLowerCase())
  );
  if (!session) { careerEntitlements = null; isFreeDownloadAdmin = false; applyCareerEntitlements(); return; }
  const { data: subscriptions, error } = await supabase.from('careerpro_subscriptions')
    .select('plan_code,status,access_starts_at,access_ends_at,current_period_start,current_period_end,created_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false });
  const now = Date.now();
  const sub = (subscriptions || []).find(item => {
    if (item.status !== 'active') return false;
    const start = item.access_starts_at || item.current_period_start;
    const end = item.access_ends_at || item.current_period_end;
    return (!start || new Date(start).getTime() <= now) &&
      (!end || new Date(end).getTime() > now);
  });
  if (error || !sub) careerEntitlements = null;
  else {
    const { data: plan } = await supabase.from('careerpro_plans')
      .select('feature_limits').eq('plan_code', sub.plan_code).eq('is_active', true).maybeSingle();
    careerEntitlements = plan?.feature_limits ? { planCode: sub.plan_code, ...plan.feature_limits } : null;
  }
  applyCareerEntitlements();
}

function applyCareerEntitlements() {
  const tier = isFreeDownloadAdmin ? 3 : planTier(careerEntitlements?.planCode);
  document.querySelectorAll('.template').forEach(button => {
    const requiredTier = templateTier[button.dataset.template] ?? 3;
    const locked = !isFreeDownloadAdmin && requiredTier > tier;
    button.disabled = locked;
    button.title = locked
      ? (requiredTier === 1 ? 'Included with Starter, Professional and Premium' : requiredTier === 2 ? 'Included with Professional and Premium' : 'Included with Premium')
      : 'Available with your plan';
    button.style.opacity = locked ? '.48' : '';
    button.dataset.requiredPlan = requiredTier === 1 ? 'Starter' : requiredTier === 2 ? 'Professional' : requiredTier === 3 ? 'Premium' : 'Free';
  });
  const fullViewButton = $('fullViewButton');
  if (fullViewButton) {
    const allowed = isFreeDownloadAdmin || tier >= 1;
    fullViewButton.disabled = !allowed;
    fullViewButton.title = allowed ? 'Open an expanded live resume preview' : 'Full view is available with an active membership';
    fullViewButton.textContent = allowed ? '⛶ Full View' : '⛶ Full View · Paid';
  }
  const download = $('download');
  if (download) {
    const allowed = isFreeDownloadAdmin || (tier >= 1 && careerEntitlements?.pdf_word_download === true);
    download.disabled = !allowed;
    download.textContent = allowed ? 'Download resume · PDF / Word' : 'PDF / Word download · Membership required';
  }
}

async function consumeCareerFeature(featureCode) {
  if (isFreeDownloadAdmin) return { allowed: true, used_count: 0, remaining: 999999, feature_limit: 999999, admin_access: true };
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


function normalizeResumeLineBreaks(value) {
  return String(value ?? '').replace(/\\n/g, '\n').replace(/\r\n?/g, '\n');
}

function formatResumeText(value) {
  return escapeHTML(normalizeResumeLineBreaks(value))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function addBoldToolbar(textarea) {
  if (!textarea || textarea.dataset.boldToolbar === 'true' || !textarea.closest('.editor')) return;
  if (textarea.id === 'atsJobDescription' || textarea.id === 'timeline') return;
  textarea.dataset.boldToolbar = 'true';
  const toolbar = document.createElement('div');
  toolbar.className = 'resume-format-toolbar';
  const bold = document.createElement('button');
  bold.type = 'button';
  bold.className = 'resume-format-bold';
  bold.innerHTML = '<strong>B</strong>';
  bold.setAttribute('aria-label', 'Bold selected text');
  bold.title = 'Bold selected text';
  bold.addEventListener('click', () => {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? start;
    const selected = textarea.value.slice(start, end);
    const insertion = selected ? '**' + selected + '**' : '**bold text**';
    textarea.setRangeText(insertion, start, end, 'select');
    if (!selected) textarea.setSelectionRange(start + 2, start + 11);
    textarea.focus();
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const hint = document.createElement('span');
  hint.textContent = 'Select text and click B to bold';
  toolbar.append(bold, hint);
  textarea.insertAdjacentElement('afterend', toolbar);
}

function cleanupTimelineLiteralMarkers() {
  const field = $('timeline');
  const label = field?.closest('label');
  if (!label) return;
  [...label.childNodes].forEach(node => {
    if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() === '\\n') {
      node.remove();
    }
  });
  if (field && /\\\\n/.test(field.value)) {
    field.value = normalizeResumeLineBreaks(field.value);
  }
}

function initBoldToolbars(root = document) {
  root.querySelectorAll('.editor textarea:not(#atsJobDescription)').forEach(addBoldToolbar);
}

function val(id) {
  const e = $(id);
  if (!e) return '';
  const normalized = normalizeResumeLineBreaks(e.value);
  if (normalized !== e.value) e.value = normalized;
  return normalized.trim();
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
        ? `<label class="wide">${l}<textarea rows="3" data-key="${k}" placeholder="${ph}">${escapeHTML(values[k])}</textarea>${exp ? `<div style="display:flex;justify-content:flex-end;margin-top:7px"><button class="small-btn" type="button" data-ai-experience>Write with AI ✦</button></div><p class="ai-field-status" role="status" aria-live="polite" style="font-size:12px;color:#64748b;margin:4px 0"></p>` : ""}</label>`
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
  initBoldToolbars(card);
  if (exp) wireAIFieldButtons();
  if (exp) renderTimelineLogoInputs();
  render();
}

function entries(id) {
  const h = $(id);

  return h
    ? [...h.querySelectorAll('.repeat-card')]
        .map(c => Object.fromEntries(
          [...c.querySelectorAll('[data-key]')]
            .map(e => [e.dataset.key, normalizeResumeLineBreaks(e.value).trim()])
        ))
        .filter(x => Object.values(x).some(Boolean))
    : [];
}

function setText(id, value, placeholder) {
  const e = $(id);
  if (e) e.innerHTML = formatResumeText(value || placeholder || '');
}

function showSection(sectionId, fieldId) {
  const s = $(sectionId);
  if (s) s.style.display = !!val(fieldId) ? 'block' : 'none';
}

function getCareerTimelineRows() {
  const raw = String(val('timeline') || '');
  const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const manualRows = [];
  const looksLikeDate = line =>
    /(?:19|20)\d{2}|\b(?:present|current|till date)\b/i.test(line);

  // Preferred format: one complete company record per line, separated by pipes.
  // Also support the older three-line format: Dates, Company, Job Title.
  for (let i = 0; i < lines.length;) {
    if (lines[i].includes('|')) {
      const parts = lines[i].split('|').map(part => part.trim());
      manualRows.push({
        dates: parts[0] || '',
        company: parts[1] || '',
        role: parts.slice(2).join(' | '),
        sourceIndex: manualRows.length
      });
      i += 1;
      continue;
    }

    if (looksLikeDate(lines[i]) && lines[i + 1]) {
      manualRows.push({
        dates: lines[i],
        company: lines[i + 1] || '',
        role: lines[i + 2] || '',
        sourceIndex: manualRows.length
      });
      i += lines[i + 2] ? 3 : 2;
      continue;
    }

    // Preserve an incomplete line instead of silently discarding user input.
    manualRows.push({
      dates: '',
      company: lines[i],
      role: '',
      sourceIndex: manualRows.length
    });
    i += 1;
  }

  // Only real company records belong in the logo uploader. Stray lines,
  // job titles and empty experience cards must not create placeholder rows.
  const validManualRows = manualRows.filter(item =>
    String(item.dates || '').trim() && String(item.company || '').trim()
  );
  if (validManualRows.length) {
    const seen = new Set();
    return validManualRows.filter(item => {
      const key = (item.dates + '|' + item.company).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  return entries('experienceList').map((item, index) => ({
    dates: item.dates || '', company: item.company || '', role: item.role || '', sourceIndex: index
  })).filter(item => String(item.company || '').trim());
}

function renderTimelineLogoInputs() {
  const host = $('timelineLogoInputs');
  if (!host) return;
  const rows = getCareerTimelineRows();
  host.innerHTML = rows.length ? rows.map(item => {
    const index = item.sourceIndex;
    const company = item.company || 'Company';
    const logo = timelineLogos[index] || '';
    return '<div class="timeline-logo-upload-row">' +
      '<div class="timeline-logo-upload-preview">' +
      (logo ? '<img src="' + logo + '" alt="' + escapeHTML(company) + ' logo">' : '<span>Logo</span>') +
      '</div><div class="timeline-logo-upload-details"><strong>' + escapeHTML(company) +
      '</strong><label class="timeline-logo-file-label" for="timelineLogo' + index + '">' +
      (logo ? 'Change company logo' : 'Upload company logo') + '</label>' +
      '<input class="timeline-logo-file" id="timelineLogo' + index + '" type="file" accept="image/png,image/jpeg,image/webp" data-timeline-logo="' + index + '">' +
      (logo ? '<button class="timeline-logo-remove" type="button" data-remove-timeline-logo="' + index + '">Remove logo</button>' : '') +
      '</div></div>';
  }).join('') : '<p class="timeline-logo-empty">Add a company under Work Experience or enter a timeline row above to upload its logo.</p>';

  host.querySelectorAll('[data-timeline-logo]').forEach(input => {
    input.addEventListener('change', event => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 1024 * 1024) {
        alert('Choose a PNG, JPG or WebP company logo under 1 MB.');
        event.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        timelineLogos[Number(input.dataset.timelineLogo)] = String(reader.result || '');
        renderTimelineLogoInputs();
        render();
      };
      reader.readAsDataURL(file);
    });
  });
  host.querySelectorAll('[data-remove-timeline-logo]').forEach(button => {
    button.addEventListener('click', () => {
      timelineLogos[Number(button.dataset.removeTimelineLogo)] = '';
      renderTimelineLogoInputs();
      render();
    });
  });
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

  const summaryHost = $('pSummary');
  const summaryLines = String(val('summary') || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (summaryHost) {
    summaryHost.innerHTML = summaryLines.length
      ? '<ul class="resume-summary-list">' + summaryLines.map(line => {
          const colon = line.indexOf(':');
          const lead = colon > 0 && colon < 55 ? '<strong>' + formatResumeText(line.slice(0, colon + 1).replace(/\*\*/g, '')) + '</strong> ' : '';
          const body = colon > 0 && colon < 55 ? line.slice(colon + 1).trim() : line;
          return '<li>' + lead + formatResumeText(body) + '</li>';
        }).join('') + '</ul>'
      : 'Add your professional summary.';
  }

  const renderFeatureList = (field, out, section, kind) => {
    const raw = String(val(field) || '').trim();
    const host = $(out);
    const split = raw
      .split(/\r?\n|\s*\|\s*|\s*[•·▪◦◆]\s*/g)
      .map(item => item
        .replace(/^[-–—\s]+/, '')
        .replace(/^(?:[\p{Extended_Pictographic}\p{Emoji_Presentation}\u{FE0F}\u{200D}]\s*)+/u, '')
        .trim())
      .filter(Boolean);
    const items = kind === 'soft'
      ? (split.length > 1 ? split : raw.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean))
      : split;
    if (host) {
      host.innerHTML = items.length
        ? '<ul class="resume-feature-list resume-feature-list--' + kind + '">' +
          items.map(item => '<li>' + formatResumeText(item) + '</li>').join('') + '</ul>'
        : '';
    }
    showSection(section, field);
  };

  renderFeatureList('competencies', 'pCompetencies', 'competencySection', 'competencies');
  renderFeatureList('certifications', 'pCertifications', 'certificationSection', 'certifications');
  renderFeatureList('softSkills', 'pSoftSkills', 'softSkillsSection', 'soft'); 
  renderFeatureList('achievements', 'pAchievements', 'achievementSection', 'achievements');

  const ex = entries('experienceList');
  const ed = entries('educationList');

  // Render career history as connected date tabs and company cards.
  const timelineItems = getCareerTimelineRows()
    .sort((a, b) => {
      const startYear = value => {
        const years = String(value.dates || '').match(/(?:19|20)\d{2}/g);
        return years ? Number(years[0]) : 9999;
      };
      const yearDiff = startYear(a) - startYear(b);
      return yearDiff || a.sourceIndex - b.sourceIndex;
    });
  const timelineSection = $('timelineSection');
  const timelineOutput = $('pTimeline');
  if (timelineOutput) {
    timelineOutput.innerHTML = timelineItems.length
      ? '<div class="career-timeline-track">' + timelineItems.map((item, timelineIndex) => {
          const company = item.company || 'Company';
          const initials = company.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
          return '<div class="career-timeline-item">' +
            '<div class="career-timeline-date">' + escapeHTML(item.dates || 'Date not specified') + '</div>' +
            '<div class="career-timeline-card">' +
            (timelineLogos[item.sourceIndex] ? '<img class="career-timeline-company-logo" src="' + timelineLogos[item.sourceIndex] + '" alt="' + escapeHTML(company) + ' logo">' : '<div class="career-timeline-logo" aria-hidden="true">' + escapeHTML(initials || 'CO') + '</div>') +
            '<div class="career-timeline-company">' + escapeHTML(company) + '</div>' +
            '</div></div>';
        }).join('') + '</div>' : '';
  }
  if (timelineSection) timelineSection.style.display = timelineItems.length ? '' : 'none';

  if ($('pExperience')) {
    $('pExperience').innerHTML = ex.length
      ? ex.map(x =>
          `<div class="entry"><strong>${escapeHTML(x.role)}${x.company ? ' | ' + escapeHTML(x.company) : ''}</strong><div class="meta">${escapeHTML(x.dates)}</div><p>${formatResumeText(x.details)}</p></div>`
        ).join('')
      : '<p>Add your work experience.</p>';
  }

  if ($('pEducation')) {
    $('pEducation').innerHTML = ed.length
      ? ed.map(x =>
          `<div class="entry"><strong>${escapeHTML(x.degree)}${x.school ? ' | ' + escapeHTML(x.school) : ''}</strong><div class="meta">${escapeHTML(x.year)}</div><p>${formatResumeText(x.eduDetails)}</p></div>`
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
    timelineLogos: timelineLogos,
    softSkills: val('softSkills'),
    experience: entries('experienceList'),
    education: entries('educationList'),
    template: document.querySelector('.template.active')?.dataset.template || 'classic',
    accentColor: selectedAccentColor,
    photo: photoData || ''
  };
}

function fill(data = {}) {
  // Restore the profile photo together with the rest of the saved resume.
  photoData = typeof data.photo === 'string' ? data.photo : '';
  timelineLogos = Array.isArray(data.timelineLogos) ? data.timelineLogos : [];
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

  renderTimelineLogoInputs();
  applyAccentColor(data.accentColor || defaultAccentColor);
  const t = data.template || 'classic';

  document.querySelectorAll('.template').forEach(b =>
    b.classList.toggle('active', b.dataset.template === t)
  );

  const r = $('resume');

  ['classic', 'modern', 'photo', 'sidebar', 'executive', 'fresher', 'executive-photo', 'minimal', 'compact', 'tech', 'creative', 'elegant', 'graduate', 'bold', 'executive-teal']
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

    message('Resume saved to your account. You can reopen and edit it anytime. Downloads require a paid plan.');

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
        body: {
          resume_id: resumeId,
          job_description: $('atsJobDescription')?.value?.trim() || ''
        }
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
      <p><strong>Keyword analysis:</strong> ${escapeHTML(data.keyword_profile || 'Profession-specific keywords')}</p>
      <h4>Matched Keywords</h4>
      <p>${data.matched_keywords.map(escapeHTML).join(', ') || 'None'}</p>
      <h4>Missing Keywords</h4>
      <p>${data.missing_keywords.map(escapeHTML).join(', ') || 'None'}</p>
      <h4>Improvement Suggestions</h4>
      <ul>${data.suggestions.map(s => `<li>${escapeHTML(s)}</li>`).join('')}</ul>
      <p>${escapeHTML(data.disclaimer)}</p>
      ${data.usage?.check_source === 'free'
        ? '<p class="ats-usage-note"><strong>One-time free check used:</strong> Your lifetime free ATS check has been used. Further checks are included in an active CareerPro membership, subject to its monthly allowance.</p>'
        : data.usage?.check_source === 'subscription' && data.usage?.feature_limit !== undefined
          ? '<p class="ats-usage-note"><strong>CareerPro membership usage:</strong> ' + Number(data.usage.used_count || 0) + ' of ' + Number(data.usage.feature_limit || 0) + ' monthly ATS checks used. ' + Number(data.usage.remaining_checks || 0) + ' remaining this month.</p>'
          : ''}
    `;

  } catch (error) {
    resultBox.textContent = error.message || 'Unable to check ATS score.';
  } finally {
    button.disabled = false;
  }
}


function normalizeResumeHeading(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractSection(text, headings) {
  const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const wanted = new Set(headings.map(normalizeResumeHeading));
  const stop = new Set([
    'professional summary','summary','profile summary','career objective','objective',
    'core competencies','skills','technical skills','key skills','areas of expertise',
    'work experience','professional experience','employment history','work history','experience',
    'education','educational qualifications','academic qualifications','qualifications',
    'certifications','certificates','licenses','achievements','awards','accomplishments',
    'projects','personal details','contact','languages','interests','references',
    'career timeline','soft skills',
    'executive contributions operational milestones across the career',
    'executive contributions operational milestones',
    'technical skills hr technology'
  ]);
  const splitParts = line => line.split(/\s*\|\s*/).map(part => part.trim()).filter(Boolean);
  let started = false;
  const out = [];
  for (const line of lines) {
    const parts = splitParts(line);
    const normalized = parts.map(normalizeResumeHeading);
    if (!started) {
      const at = normalized.findIndex(part => wanted.has(part) || [...wanted].some(heading => part.startsWith(heading + ' ')));
      if (at < 0) continue;
      started = true;
      const remainder = parts.slice(at + 1);
      const stopAt = remainder.findIndex(part => stop.has(normalizeResumeHeading(part)));
      out.push(...(stopAt >= 0 ? remainder.slice(0, stopAt) : remainder));
      if (stopAt >= 0) break;
      continue;
    }
    const stopAt = normalized.findIndex(part => stop.has(part));
    if (stopAt >= 0) {
      out.push(...parts.slice(0, stopAt));
      break;
    }
    out.push(line);
  }
  return out.join('\n').trim();
}

function parseResumeTextIntoBuilder(text) {
  const clean = String(text || '').replace(/\u00a0/g, ' ').replace(/\r/g, '').replace(/\\n/g, '\n');
  const lines = clean.split(/\n/).map(line => line.trim()).filter(Boolean);
  const flat = clean.replace(/\s+/g, ' ');
  const email = flat.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phone = flat.match(/(?:\+?\d[\d ()-]{7,}\d)/)?.[0]?.replace(/\s+/g, ' ').trim() || '';

  const headingSet = /^(RESUME|CURRICULUM VITAE|PROFILE|PROFILE SUMMARY|PROFESSIONAL SUMMARY|SUMMARY|CORE COMPETENCIES|EDUCATION|WORK EXPERIENCE|PROFESSIONAL EXPERIENCE|CAREER TIMELINE|CERTIFICATIONS|SOFT SKILLS|CONTACT|PERSONAL DETAILS|TECHNICAL SKILLS|ACHIEVEMENTS & RECOGNITION)$/i;
  const name = lines.slice(0, 20).find(line =>
    /^[A-Z][A-Z .'-]{3,55}$/.test(line) && !headingSet.test(line) &&
    !/@/.test(line) && !/\b(?:19|20)\d{2}\b/.test(line)
  ) || lines.slice(0, 15).find(line =>
    /^[A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,3}$/.test(line) && !headingSet.test(line)
  ) || '';

  const nameIndex = name ? lines.indexOf(name) : -1;
  const headerLines = lines.slice(Math.max(0, nameIndex + 1), Math.max(0, nameIndex + 5));
  const title = headerLines.find(line =>
    line.length > 5 && line.length < 130 && !/@/.test(line) &&
    !/https?:/i.test(line) && !/\+?\d[\d ()-]{7,}/.test(line) &&
    !/\b(?:Bangalore|Bengaluru|Delhi|Mumbai|Chennai|Hyderabad|India)\b/i.test(line)
  ) || '';
  const headerContactLine = headerLines.find(line => /@/.test(line) && /\d{7,}/.test(line)) || flat;
  const locationMatch = headerContactLine.match(/\b(?:Bangalore|Bengaluru|Delhi|Mumbai|Chennai|Hyderabad|Pune|Kolkata|Gurugram|Gurgaon|Noida|Faridabad)\b(?:,\s*[A-Za-z ]+)?/i);
  const location = locationMatch?.[0] || '';

  const summary = extractSection(clean, ['profile summary','professional summary','summary','career objective','objective']);
  const skills = extractSection(clean, ['core competencies','key competencies','skills','technical skills','key skills','areas of expertise']);
  const certifications = extractSection(clean, ['certifications','certificates','licenses','licences']);
  const achievements = extractSection(clean, ['achievements','accomplishments','key achievements','achievements & recognition','executive contributions & operational milestones across the career','executive contributions & achievements']);
  const softSkillsRaw = extractSection(clean, ['soft skills','personal skills']);
  const educationDegreePattern = /\b(?:Bachelor of (?:Commerce|Arts|Science|Business Administration|Technology|Engineering)|Master of (?:Commerce|Arts|Science|Business Administration|Technology|Engineering)|BBA|B\.?Com\.?|B\.?A\.?|B\.?Sc\.?|M\.?Com\.?|M\.?A\.?|M\.?Sc\.?|MBA|Diploma(?: in [A-Za-z ]+)?|Higher Secondary Certificate|Senior Secondary Certificate|Class\s*(?:10|12)|12th|10th)\b/i;
  const softSkills = softSkillsRaw.split(/\r?\n/).flatMap(line => line.split(/\s{3,}/))
    .map(x => x.replace(/^[•·○o\-🏆\s]+/, '').trim())
    .filter(x => x && !educationDegreePattern.test(x) && !/^(education|certifications?|soft skills(?:\s*(?:&\s*)?education)?)$/i.test(x) && !/\b(?:19|20)\d{2}\b/.test(x) && !/\b(?:university|college|school|board)\b/i.test(x))
    .join(', ');

  const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const dateRange = new RegExp('^(?:' + month + '\\s+\\d{4}|(?:19|20)\d{2})\\s*(?:–|-|to)\\s*(?:' + month + '\\s+\\d{4}|(?:19|20)\d{2}|Present|Current|Till Date)$', 'i');
  const roleRows = [];

  // Company | Job title followed by a separate date line.
  lines.forEach((line, index) => {
    const parts = line.split('|').map(part => part.trim()).filter(Boolean);
    if (parts.length === 2 && dateRange.test(lines[index + 1] || '')) {
      roleRows.push({ index, company: parts[0], role: parts[1], dates: lines[index + 1] });
    }
  });

  // Also support date | company | title and title | company | date.
  lines.forEach((line, index) => {
    const parts = line.split('|').map(part => part.trim()).filter(Boolean);
    if (parts.length < 3) return;
    const dateIndex = parts.findIndex(part => dateRange.test(part));
    if (dateIndex === 0) roleRows.push({ index, dates: parts[0], company: parts[1], role: parts.slice(2).join(' | ') });
    else if (dateIndex === 2) roleRows.push({ index, role: parts[0], company: parts[1], dates: parts[2] });
  });
  if (!roleRows.length) {
    for (let i = 0; i < lines.length - 2; i++) {
      if (dateRange.test(lines[i]) && lines[i + 1].includes('|')) {
        const parts = lines[i + 1].split('|').map(x => x.trim());
        roleRows.push({ index: i, dates: lines[i], company: parts[0], role: parts.slice(1).join(' | ') });
      }
    }
  }
  roleRows.sort((a,b) => a.index - b.index);
  const uniqueRoles = roleRows.filter((row,index,all) =>
    all.findIndex(x => x.company.toLowerCase() === row.company.toLowerCase() &&
      x.role.toLowerCase() === row.role.toLowerCase() && x.dates.toLowerCase() === row.dates.toLowerCase()) === index
  );

  const achievementsStart = lines.findIndex(line => /^achievements(?: & recognition)?$|^education$|^soft skills\s*&\s*education$|^soft skills\s+education$/i.test(line));
  const experienceEntries = uniqueRoles.map(row => {
    const nextRole = uniqueRoles.find(other => other.index > row.index);
    const endAt = nextRole ? nextRole.index : (achievementsStart > row.index ? achievementsStart : lines.length);
    const rowAt = row.index;
    const details = lines.slice(rowAt + 1, endAt).filter(line =>
      line !== row.dates && !headingSet.test(line) && !educationDegreePattern.test(line) && !/^soft skills\s*&\s*education$/i.test(line) &&
      !/^(record to report & general ledger|financial reporting & reconciliations|fixed asset accounting & systems|ownership & process improvement)$/i.test(line)
    ).join('\n');
    return { role: row.role, company: row.company, dates: row.dates, details };
  });

  const educationEntries = [];
  const educationLines = lines.filter(line => educationDegreePattern.test(line));
  educationLines.forEach(line => {
    const match = line.match(educationDegreePattern);
    if (!match) return;
    const trailing = line.slice(match.index + match[0].length);
    const abbreviation = trailing.match(/^\s*\((?:B\.?Com\.?|B\.?A\.?|B\.?Sc\.?|M\.?Com\.?|M\.?A\.?|M\.?Sc\.?)\)/i)?.[0] || '';
    const degree = (match[0] + abbreviation).trim().replace(/[|•·\s]+$/, '');
    const remainder = trailing.slice(abbreviation.length);
    const parts = remainder.split(/\s*\|\s*/).map(part =>
      part.replace(/^[•·○o🏆\-\s]+/, '').trim()
    ).filter(Boolean);
    const school = parts.find(part => /\b(college|university|institute|school|board)\b/i.test(part)) || '';
    const year = parts.map(part => part.match(/\b(?:19|20)\d{2}\b/)?.[0]).find(Boolean) || '';
    if (!educationEntries.some(item => item.degree.toLowerCase() === degree.toLowerCase())) {
      educationEntries.push({ degree, school, year, eduDetails: '' });
    }
  });

  const competencies = skills.split(/\r?\n/).flatMap(line => line.split('|'))
    .map(x => x.trim())
    .filter(x => x && !/^(core competencies|technical skills)$/i.test(x))
    .join('\n');

  return {
    name, title, email, phone, location,
    summary: summary.replace(/\s+/g, ' ').trim(),
    competencies,
    softSkills: softSkills.replace(/\s*\|\s*/g, '\n').replace(/\s{2,}/g, ' ').trim(),
    certifications: certifications.split(/\r?\n/).flatMap(line => line.split(/\s*\|\s*/))
      .map(item => item.replace(/^[•·▪◦◆\-–—\s]+/, '').trim())
      .filter(Boolean).join('\n'),
    achievements: achievements.split(/\r?\n/).map(line => line.replace(/^[•·▪◦◆\-–—\s]+/, '').trim()).filter(Boolean).join('\n'),
    experienceEntries,
    timeline: uniqueRoles.map(item => [item.dates, item.company, item.role].filter(Boolean).join(' | ')).join('\n'),
    educationEntries
  };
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
    const extracted = await extractDocumentText(file);
    const parsed = parseResumeTextIntoBuilder(extracted.text);
    if (extracted.photo) {
      photoData = extracted.photo;
    }
    const setIfPresent = (id, value) => {
      if (!value || !$(id)) return;
      $(id).value = value;
      $(id).dispatchEvent(new Event('input', { bubbles: true }));
      $(id).dispatchEvent(new Event('change', { bubbles: true }));
    };
    setIfPresent('name', parsed.name);
    setIfPresent('title', parsed.title);
    setIfPresent('email', parsed.email);
    setIfPresent('phone', parsed.phone);
    setIfPresent('location', parsed.location);
    setIfPresent('summary', parsed.summary);
    setIfPresent('competencies', parsed.competencies);
    setIfPresent('certifications', parsed.certifications);
    setIfPresent('achievements', parsed.achievements);
    setIfPresent('softSkills', parsed.softSkills);
    setIfPresent('timeline', parsed.timeline);

    if (parsed.educationEntries?.length) {
      $('educationList').innerHTML = '';
      parsed.educationEntries.forEach(entry => addEntry('edu', entry));
    }
    if (parsed.experienceEntries?.length) {
      $('experienceList').innerHTML = '';
      parsed.experienceEntries.forEach(entry => addEntry('exp', entry));
    }
    const filled = [
      parsed.name, parsed.title, parsed.email, parsed.phone, parsed.location,
      parsed.summary, parsed.competencies, parsed.certifications,
      parsed.achievements, parsed.softSkills, parsed.timeline
    ].filter(Boolean).length + (parsed.experienceEntries?.length || 0) + (parsed.educationEntries?.length || 0);
    if (extracted.photo) status.dataset.photoExtracted = 'true';
    if (filled < 2) {
      status.textContent = 'The file opened, but CareerPro could not identify the resume sections. This may be a scanned PDF or a complex layout. Try a text-based DOCX or a simpler PDF. No existing fields were cleared.';
    } else {
      status.textContent = 'CareerPro extracted ' + filled + ' groups of details' + (extracted.photo ? ' and your profile photo.' : '. No embedded profile photo was detected; please upload your photo separately using the Profile photo field.') + ' Please review every field before saving.';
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
async function imageBlobToDataURL(blob) {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the embedded profile photo.'));
    reader.readAsDataURL(blob);
  });
}

async function chooseBestImageBlob(blobs) {
  let best = null;
  let bestScore = 0;
  for (const blob of blobs) {
    try {
      const bitmap = await createImageBitmap(blob);
      const width = bitmap.width;
      const height = bitmap.height;
      const ratio = width / Math.max(height, 1);
      const area = width * height;
      // Accept high-resolution portraits too; reject page-sized backgrounds,
      // tiny icons and very wide decorative banners.
      const usableSize = Math.max(width, height) <= 2600 && area >= 9000 && area <= 4200000;
      const portraitLike = ratio >= 0.58 && ratio <= 1.8;
      const score = usableSize && portraitLike
        ? Math.sqrt(area) * (1.8 - Math.abs(1 - ratio) * 0.5)
        : 0;
      if (score > bestScore) { best = blob; bestScore = score; }
      bitmap.close?.();
    } catch {}
  }
  return best;
}
async function extractDOCXPhoto(file) {
  const JSZip = (await import('https://esm.sh/jszip@3.10.1')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const media = zip.folder('word/media');
  if (!media) return '';
  const blobs = [];
  for (const [name, entry] of Object.entries(media.files)) {
    if (entry.dir || !/\.(png|jpe?g|webp|gif)$/i.test(name)) continue;
    const blob = await entry.async('blob');
    blobs.push(blob);
  }
  const best = await chooseBestImageBlob(blobs);
  return best ? await imageBlobToDataURL(best) : '';
}

async function extractPDFPhoto(pdf) {
  const candidates = [];
  const imageOps = new Set([
    pdfjsLib.OPS.paintImageXObject,
    pdfjsLib.OPS.paintJpegXObject,
    pdfjsLib.OPS.paintInlineImageXObject,
    pdfjsLib.OPS.paintImageMaskXObject,
    pdfjsLib.OPS.paintImageXObjectRepeat
  ].filter(value => value !== undefined));

  const addImage = async image => {
    if (!image) return;
    try {
      if (image.bitmap) {
        const canvas = document.createElement('canvas');
        canvas.width = image.bitmap.width;
        canvas.height = image.bitmap.height;
        canvas.getContext('2d').drawImage(image.bitmap, 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (blob) candidates.push(blob);
      } else if (image.data && image.width && image.height) {
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        const pixels = new Uint8ClampedArray(image.width * image.height * 4);
        const src = image.data;
        if (src.length === pixels.length) pixels.set(src);
        else if (src.length === image.width * image.height * 3) {
          for (let p = 0, q = 0; p < src.length; p += 3, q += 4) {
            pixels[q] = src[p]; pixels[q + 1] = src[p + 1]; pixels[q + 2] = src[p + 2]; pixels[q + 3] = 255;
          }
        } else return;
        ctx.putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (blob) candidates.push(blob);
      }
    } catch (error) {
      console.warn('Could not decode embedded PDF image:', error);
    }
  };

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const operatorList = await page.getOperatorList();
    for (let i = 0; i < operatorList.fnArray.length; i++) {
      if (!imageOps.has(operatorList.fnArray[i])) continue;
      const args = operatorList.argsArray[i] || [];
      const imageArg = args[0];
      if (!imageArg) continue;
      // Inline image operators can provide pixel data directly.
      if (typeof imageArg === 'object') await addImage(imageArg);
      // Named XObjects are stored by PDF.js on page/common object caches.
      if (typeof imageArg === 'string') {
        const image = await new Promise(resolve => {
          let settled = false;
          const done = value => { if (!settled) { settled = true; resolve(value); } };
          try {
            if (page.objs?.has?.(imageArg)) return done(page.objs.get(imageArg));
            if (page.commonObjs?.has?.(imageArg)) return done(page.commonObjs.get(imageArg));
            page.objs?.get?.(imageArg, done);
            page.commonObjs?.get?.(imageArg, done);
            setTimeout(() => done(null), 900);
          } catch { done(null); }
        });
        await addImage(image);
      }
    }
  }
  const best = await chooseBestImageBlob(candidates);
  return best ? await imageBlobToDataURL(best) : '';
}
async function extractPDF(file) {
  const pdfjs = await import(
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'
  );
  pdfjsLib = pdfjs;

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

    // Rebuild visual lines using the right edge of each text run. The previous
    // version compared start positions only, merging separate columns and
    // corrupting section extraction in multi-column CVs.
    const positioned = content.items
      .filter(item => item.str && item.str.trim())
      .map(item => ({
        text: item.str.trim(),
        x: item.transform?.[4] || 0,
        y: item.transform?.[5] || 0,
        width: Math.max(0, item.width || 0)
      }))
      .sort((a,b) => Math.abs(b.y-a.y) > 2.5 ? b.y-a.y : a.x-b.x);
    const rows = [];
    for (const item of positioned) {
      let row = rows.find(r => Math.abs(r.y-item.y) <= 2.5);
      if (!row) { row={y:item.y,items:[]}; rows.push(row); }
      row.items.push(item);
    }
    const pageText = rows.sort((a,b)=>b.y-a.y).flatMap(row => {
      row.items.sort((a,b)=>a.x-b.x);
      const columns = [];
      let current = [];
      let previousRight = null;
      for (const item of row.items) {
        const gap = previousRight === null ? 0 : item.x - previousRight;
        // A wide horizontal gap indicates a new column, not a word separator.
        if (current.length && gap > 42) {
          columns.push(current.map(part => part.text).join(' ').trim());
          current = [];
        }
        current.push(item);
        previousRight = item.x + item.width;
      }
      if (current.length) columns.push(current.map(part => part.text).join(' ').trim());
      return columns.filter(Boolean);
    }).join('\n');

    fullText += '\n' + pageText;
  }

  let photo = '';
  try {
    photo = await Promise.race([
      extractPDFPhoto(pdf),
      new Promise(resolve => setTimeout(() => resolve(''), 5000))
    ]);
  } catch (error) {
    console.warn('Optional PDF photo extraction skipped:', error);
  }
  return { text: fullText.trim(), photo };
}

// EXTRACT DOCX TEXT IN THE BROWSER
async function extractDOCX(file) {
  const mammoth = await import('https://esm.sh/mammoth@1.9.0');
  const buffer = await file.arrayBuffer();
  const converted = await mammoth.convertToHtml({ arrayBuffer: buffer });
  const parsed = new DOMParser().parseFromString(converted.value || '', 'text/html');
  const output = [];

  const cellText = cell => {
    const paragraphs = [...cell.querySelectorAll('p')]
      .map(p => p.textContent.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    return paragraphs.length ? paragraphs.join('\n') : cell.textContent.replace(/\s+/g, ' ').trim();
  };

  const walk = node => {
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'table') {
      [...node.querySelectorAll('tr')].filter(row => row.closest('table') === node).forEach(row => {
        const cells = [...row.children]
          .filter(child => ['td','th'].includes(child.tagName.toLowerCase()))
          .map(cellText).filter(Boolean);
        if (cells.length) output.push(cells.join(' | '));
      });
      return;
    }
    if (tag === 'p' || /^h[1-6]$/.test(tag)) {
      const value = node.textContent.replace(/\s+/g, ' ').trim();
      if (value) output.push(value);
      return;
    }
    [...node.children].forEach(walk);
  };
  [...parsed.body.children].forEach(walk);

  let text = output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 50) {
    const raw = await mammoth.extractRawText({ arrayBuffer: buffer });
    text = (raw.value || '').trim();
  }

  let photo = '';
  try {
    photo = await Promise.race([
      extractDOCXPhoto(file),
      new Promise(resolve => setTimeout(() => resolve(''), 5000))
    ]);
  } catch (error) {
    console.warn('Optional DOCX photo extraction skipped:', error);
  }
  return { text, photo };
}

// EXTRACT DOCUMENT TEXT
async function extractDocumentText(file) {
  const validation = validateDocument(file);

  if (validation) throw new Error(validation);

  const extension = file.name.split('.').pop().toLowerCase();

  let extracted;

  if (extension === 'pdf') {
    extracted = await extractPDF(file);
  } else if (extension === 'docx') {
    extracted = await extractDOCX(file);
  } else {
    throw new Error('Unsupported document format.');
  }

  const text = extracted?.text || '';
  if (!text || text.length < 50) {
    throw new Error(
      'Could not extract enough text. Your PDF may be scanned or image-based. Please upload a text-readable PDF or DOCX.'
    );
  }

  return { text, photo: extracted.photo || '' };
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

    // AI entitlement and usage are enforced by the careerpro-ai-analysis Edge Function.

    resultBox.textContent = 'Extracting resume text...';

    const resumeExtracted = await extractDocumentText(resumeFile);
    const resumeText = resumeExtracted.text;

    let jobDescription = jdTextInput;

    if (jdFile) {
      resultBox.textContent = 'Extracting job description...';
      const jdExtracted = await extractDocumentText(jdFile);
      jobDescription = jdExtracted.text;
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
      'Privacy notice: the extracted text from your resume and job description was sent to the configured AI service for analysis. The analysis service applies server-side personal-data redaction before AI processing. Please still review the site privacy policy before uploading documents.';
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



async function rewriteAIField(field,target,status,button){
 if(!target||!status||!button)return;
 const original=target.value.trim();
 if(original.length<8){status.textContent='Add some real information first so AI can improve it.';return;}
 if(!window.confirm('AI processing consent: This field and relevant resume context will be sent to CareerPro AI. Common contact details are redacted first. Continue?')){status.textContent='Cancelled. No text was sent.';return;}
 const d=collect(),context=JSON.stringify({name:d.name,title:d.title,summary:d.summary,experience:d.experience,achievements:d.achievements,competencies:d.competencies,softSkills:d.softSkills,education:d.education});
 button.disabled=true;status.textContent='AI is improving this section…';
 try{
  const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Please sign in to use AI writing.');
  const {data,error}=await supabase.functions.invoke('careerpro-ai-writing',{body:{task:'field_rewrite',field,source_text:JSON.stringify({selected_text:original,resume_context:context}),consent_to_ai_processing:true}});
  if(error)throw error;if(!data?.success||!data.result?.rewritten_text)throw new Error(data?.error||'AI could not improve this field.');
  target.value=data.result.rewritten_text;target.dispatchEvent(new Event('input',{bubbles:true}));render();status.textContent='AI suggestion inserted. Review and edit before saving.';
 }catch(e){status.textContent=e.message||'AI writing could not be completed.';}
 finally{button.disabled=false;}
}
function wireAIFieldButtons(){
 document.querySelectorAll('[data-ai-field]').forEach(button=>{if(button.dataset.aiWired)return;button.dataset.aiWired='true';button.addEventListener('click',()=>{
  const field=button.dataset.aiField,target=field==='skills'?(button.id==='writeSoftSkillsWithAI'?$('softSkills'):$('competencies')):$(field);
  rewriteAIField(field,target,button.parentElement.nextElementSibling,button);
 });});
 document.querySelectorAll('[data-ai-experience]').forEach(button=>{if(button.dataset.aiWired)return;button.dataset.aiWired='true';button.addEventListener('click',()=>{
  const card=button.closest('.repeat-card');
  rewriteAIField('experience',card?.querySelector('[data-key="details"]'),button.parentElement.nextElementSibling,button);
 });});
}

async function suggestProfessionalTitlesWithAI(){
 const button=$('suggestTitleWithAI'),status=$('titleAIStatus'),box=$('titleAISuggestions');
 if(!button||!status||!box)return;
 if(!window.confirm('AI processing consent: Your resume content will be sent to CareerPro AI to suggest accurate professional titles. Common contact details are redacted first. Continue?')){status.textContent='Cancelled. Your resume has not been sent.';return;}
 const d=collect();
 const source=JSON.stringify({current_title:d.title,summary:d.summary,competencies:d.competencies,certifications:d.certifications,achievements:d.achievements,timeline:d.timeline,softSkills:d.softSkills,experience:d.experience,education:d.education});
 if(source.replace(/[^a-z0-9]/gi,'').length<80){status.textContent='Add work experience, skills or a professional summary first.';return;}
 button.disabled=true;status.textContent='AI is reviewing your CV…';box.innerHTML='';
 try{
  const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Please sign in to use AI title suggestions.');
  const {data,error}=await supabase.functions.invoke('careerpro-ai-writing',{body:{task:'title_suggestions',source_text:source,consent_to_ai_processing:true}});
  if(error)throw error;if(!data?.success||!Array.isArray(data.result?.title_suggestions)||!data.result.title_suggestions.length)throw new Error(data?.error||'AI could not prepare title suggestions.');
  const esc=s=>escapeHTML(String(s||''));
  status.textContent='Choose the title that best reflects your actual experience:';
  box.innerHTML=data.result.title_suggestions.map((item,i)=>'<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border:1px solid #ddd6fe;border-radius:10px;padding:10px 12px;background:#faf8ff"><div><strong>'+esc(item.title)+'</strong><div style="font-size:12px;color:#64748b;margin-top:3px">'+esc(item.reason)+'</div></div><button type="button" class="small-btn" data-apply-title="'+i+'">Use this title</button></div>').join('');
  box.querySelectorAll('[data-apply-title]').forEach(b=>b.addEventListener('click',()=>{const item=data.result.title_suggestions[Number(b.dataset.applyTitle)];if(!item?.title)return;$('title').value=item.title;$('title').dispatchEvent(new Event('input',{bubbles:true}));$('title').dispatchEvent(new Event('change',{bubbles:true}));render();status.textContent='Title applied. You can edit it anytime.';}));
 }catch(e){status.textContent=e.message||'AI title suggestions could not be generated.';}
 finally{button.disabled=false;}
}

async function writeSummaryWithAI(){
 const button=$('writeSummaryWithAI'),status=$('summaryAIStatus');if(!button||!status)return;
 if(!window.confirm('AI processing consent: Your resume details will be sent to CareerPro AI to write an improved professional summary. Common contact details are redacted first. Do you agree and want to continue?')){status.textContent='AI writing cancelled. Your resume has not been sent.';return;}
 const d=collect();
 const source=JSON.stringify({name:d.name,title:d.title,summary:d.summary,competencies:d.competencies,certifications:d.certifications,achievements:d.achievements,timeline:d.timeline,softSkills:d.softSkills,experience:d.experience,education:d.education});
 if(source.replace(/[^a-z0-9]/gi,'').length<80){status.textContent='Add your job title and some real experience or skills first.';return;}
 button.disabled=true;status.textContent='AI is writing your professional summary…';
 try{
  const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Please sign in to use Premium AI writing.');
  const {data,error}=await supabase.functions.invoke('careerpro-ai-writing',{body:{task:'resume_suggestions',source_text:source,job_description:'',consent_to_ai_processing:true}});
  if(error)throw error;if(!data?.success||!data.result?.summary_suggestion)throw new Error(data?.error||'AI could not prepare a summary.');
  $('summary').value=data.result.summary_suggestion;render();status.textContent='AI suggestion added. Please review and edit it before saving.';
 }catch(e){status.textContent=e.message||'AI writing could not be completed.';}
 finally{button.disabled=false;}
}

async function runAIResumeSuggestions(){
 const button=$('getAIResumeSuggestions'),box=$('aiResumeResult');if(!button||!box)return;
 if(!$('aiResumeConsent')?.checked){box.textContent='Please accept AI processing consent first.';return;}
 const d=collect();
 const source=JSON.stringify({name:d.name,title:d.title,summary:d.summary,competencies:d.competencies,certifications:d.certifications,achievements:d.achievements,timeline:d.timeline,softSkills:d.softSkills,experience:d.experience,education:d.education});
 if(source.replace(/[^a-z0-9]/gi,'').length<80){box.textContent='Please add your resume details before requesting suggestions.';return;}
 button.disabled=true;box.textContent='Preparing your AI suggestions…';
 try{
  const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Please sign in to use Premium AI Resume Suggestions.');
  const {data,error}=await supabase.functions.invoke('careerpro-ai-writing',{body:{task:'resume_suggestions',source_text:source,job_description:val('aiResumeJd'),consent_to_ai_processing:true}});
  if(error)throw error;if(!data?.success||!data.result)throw new Error(data?.error||'Could not generate suggestions.');
  const r=data.result,esc=s=>escapeHTML(String(s||''));
  box.innerHTML='<h4>Suggested professional summary</h4><p>'+esc(r.summary_suggestion)+'</p><h4>Experience improvements</h4>'+(r.experience_suggestions||[]).map((x,i)=>'<div style="border-top:1px solid #dbe3ec;padding:10px 0"><p><b>Current:</b> '+esc(x.current_text)+'</p><p><b>Suggested:</b> '+esc(x.improved_text)+'</p><p>'+esc(x.reason)+'</p><button type="button" class="small-btn" data-ai-experience="'+i+'">Copy suggestion to experience</button></div>').join('')+'<h4>Skills to highlight</h4><p>'+esc((r.skills_to_highlight||[]).join(', '))+'</p><h4>Information to confirm</h4><ul>'+(r.missing_information_to_confirm||[]).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><h4>Wording tips</h4><ul>'+(r.wording_tips||[]).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><button type="button" class="small-btn" id="applyAISummary">Apply suggested summary</button>';
  $('applyAISummary')?.addEventListener('click',()=>{if($('summary')){$('summary').value=r.summary_suggestion||'';render();}});
  box.querySelectorAll('[data-ai-experience]').forEach(b=>b.addEventListener('click',()=>{const x=r.experience_suggestions[Number(b.dataset.aiExperience)];const t=$('experienceList')?.querySelector('textarea');if(t&&x?.improved_text){t.value=[t.value,x.improved_text].filter(Boolean).join('\n');render();}else if(x?.improved_text)box.insertAdjacentHTML('beforeend','<p>Copy into the relevant experience field: '+esc(x.improved_text)+'</p>');}));
 }catch(e){box.textContent=e.message||'AI suggestions could not be generated.';}
 finally{button.disabled=false;}
}

const initializeCareerProBuilder = async () => {
  // Reliable template selection: bind at the document level so template cards
  // remain selectable even if another optional initializer fails.
  const freeTemplates = new Set(['classic', 'executive', 'fresher', 'minimal', 'compact']);
  document.querySelectorAll('.template').forEach(button => {
    if (freeTemplates.has(button.dataset.template)) {
      button.disabled = false;
      button.removeAttribute('disabled');
      button.style.pointerEvents = 'auto';
      button.style.opacity = '';
    }
  });
  if (!document.documentElement.dataset.careerProTemplateClick) {
    document.documentElement.dataset.careerProTemplateClick = 'true';
    document.addEventListener('click', event => {
      const button = event.target.closest('.template');
      if (!button) return;
      const template = button.dataset.template;
      if (!freeTemplates.has(template) && button.disabled) return;
      const resume = $('resume');
      if (!resume) return;
      document.querySelectorAll('.template').forEach(card => {
        const active = card === button;
        card.classList.toggle('active', active);
        card.setAttribute('aria-pressed', String(active));
      });
      ['classic', 'modern', 'photo', 'sidebar', 'executive', 'fresher',
       'executive-photo', 'minimal', 'compact', 'tech', 'creative',
       'elegant', 'graduate', 'bold', 'executive-teal']
        .forEach(name => resume.classList.remove('template-' + name));
      resume.classList.add('template-' + template);
      applyAccentColor(selectedAccentColor);
      render();
    }, true);
  }
  // Keep the preview synchronized even when fields are added or restored
  // dynamically; delegated listeners cover both existing and future controls.
  if (!document.documentElement.dataset.careerProPreviewSync) {
    document.documentElement.dataset.careerProPreviewSync = 'true';
    const syncPreview = event => {
      const target = event.target;
      if (!target || !target.matches('input:not([type="file"]), textarea, select')) return;
      if (!target.closest('.editor')) return;
      try {
        render();
        const preview = $('resume');
        if (preview) preview.dataset.previewReady = 'true';
      } catch (error) {
        console.error('CareerPro live preview update failed:', error);
        const status = $('importResumeStatus') || $('saveMessage');
        if (status) status.textContent = 'Live preview error: ' + (error?.message || 'Please refresh the page.');
      }
    };
    // Bind directly to the editor as well as document delegation so dynamically
    // added fields and browsers with differing event propagation stay in sync.
    const editorHost = document.querySelector('.editor');
    editorHost?.addEventListener('input', syncPreview, true);
    editorHost?.addEventListener('change', syncPreview, true);
    document.addEventListener('input', syncPreview, true);
    document.addEventListener('change', syncPreview, true);
  }
  cleanupTimelineLiteralMarkers();
  initBoldToolbars();
  renderTimelineLogoInputs();
  $('timeline')?.addEventListener('input', () => { renderTimelineLogoInputs(); render(); });
  document.querySelectorAll('[data-accent-color]').forEach(button => button.addEventListener('click', () => applyAccentColor(button.dataset.accentColor)));
  $('customAccentColor')?.addEventListener('input', event => applyAccentColor(event.target.value));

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

  // RESET THE CURRENT EDITOR ONLY — this never deletes saved account resumes.
  $('reset')?.addEventListener('click', () => {
    const confirmed = window.confirm(
      'Clear all details currently entered in this builder? This will not delete any resume already saved to your account.'
    );
    if (!confirmed) return;

    [
      'resumeTitle', 'name', 'title', 'email', 'phone', 'location',
      'summary', 'competencies', 'certifications', 'achievements',
      'timeline', 'softSkills', 'photo', 'importResumeFile',
      'aiResumeUpload', 'aiJdUpload', 'aiJdText'
    ].forEach(id => {
      const field = $(id);
      if (field) field.value = '';
    });

    $('experienceList').innerHTML = '';
    $('educationList').innerHTML = '';
    photoData = '';
    timelineLogos = [];

    document.querySelectorAll('.template').forEach(button => {
      const active = button.dataset.template === 'classic';
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const resume = $('resume');
    if (resume) {
      [...resume.classList].filter(name => name.startsWith('template-'))
        .forEach(name => resume.classList.remove(name));
      resume.classList.add('template-classic');
    }
    applyAccentColor(defaultAccentColor);
    renderTimelineLogoInputs();
    render();
    message('The current builder fields have been cleared. Your saved resumes are unchanged.');
  });

  $('suggestTitleWithAI')?.addEventListener('click', suggestProfessionalTitlesWithAI);

  // Template selection is handled once by the delegated capture listener above.
  // Avoid a second per-button handler that could override the selected state.

  // RAZORPAY PLAN BUTTONS
  $('buyCareerPlus')?.addEventListener('click', () =>
    startCareerProPayment('career_plus')
  );
  $('buyCareerPro')?.addEventListener('click', () =>
    startCareerProPayment('career_pro')
  );

  // PAID CUSTOMER FULL VIEW
  const fullViewButton = $('fullViewButton');
  fullViewButton?.addEventListener('click', () => {
    if (!isFreeDownloadAdmin && planTier(careerEntitlements?.planCode) < 1) {
      alert('Full View is available with an active Starter, Professional or Premium membership. Please check your plan.');
      return;
    }
    const isOpen = document.body.classList.toggle('resume-full-view');
    fullViewButton.setAttribute('aria-pressed', String(isOpen));
    fullViewButton.textContent = isOpen ? '✕ Exit Full View' : '⛶ Full View';
    document.body.style.overflow = isOpen ? 'hidden' : '';
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('resume-full-view')) {
      document.body.classList.remove('resume-full-view');
      document.body.style.overflow = '';
      if (fullViewButton) {
        fullViewButton.setAttribute('aria-pressed', 'false');
        fullViewButton.textContent = '⛶ Full View';
      }
    }
  });

  let html2pdfLoaderPromise = null;

  function loadHtml2Pdf() {
    if (typeof window.html2pdf === 'function') return Promise.resolve(window.html2pdf);
    if (html2pdfLoaderPromise) return html2pdfLoaderPromise;

    html2pdfLoaderPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.3/dist/html2pdf.bundle.min.js';
      script.async = true;
      script.onload = () => {
        if (typeof window.html2pdf === 'function') resolve(window.html2pdf);
        else reject(new Error('The PDF library loaded but its download function was not available. Please refresh and try again.'));
      };
      script.onerror = () => {
        html2pdfLoaderPromise = null;
        reject(new Error('Could not load the PDF generator. Check your internet connection and try again.'));
      };
      document.head.appendChild(script);
    });

    return html2pdfLoaderPromise;
  }

  async function downloadResumePDF() {
    const preview = $('resume');
    if (!preview) throw new Error('Resume preview is not ready yet.');

    const heading = preview.querySelector('.resume-header h1')?.textContent?.trim() || 'CareerPro-Resume';
    const filename = heading
      .replace(/[^a-z0-9 -]/gi, '')
      .replace(/\s+/g, '-')
      .slice(0, 55) || 'CareerPro-Resume';

    // Export from a fixed-width off-screen copy so the editor/preview column
    // cannot squeeze the resume into a narrow PDF capture area.
    const html2pdf = await loadHtml2Pdf();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const exportHost = document.createElement('div');
    exportHost.setAttribute('aria-hidden', 'true');
    exportHost.style.cssText = 'position:fixed;left:0;top:0;width:794px;min-width:794px;max-width:794px;z-index:2147483647;overflow:visible;background:#fff;pointer-events:none;';
    const exportNode = preview.cloneNode(true);
    exportNode.style.setProperty('width', '794px', 'important');
    exportNode.style.setProperty('min-width', '794px', 'important');
    exportNode.style.setProperty('max-width', '794px', 'important');
    exportNode.style.setProperty('margin', '0', 'important');
    exportNode.style.setProperty('box-sizing', 'border-box', 'important');
    exportHost.appendChild(exportNode);
    document.body.appendChild(exportHost);

    try {
      await html2pdf()
        .set({
          margin: [8, 8, 8, 8],
          filename: filename + '.pdf',
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 1,
            useCORS: true,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            windowWidth: 1200
          },
          jsPDF: {
            unit: 'mm',
            format: 'a4',
            orientation: 'portrait',
            compress: true
          },
          pagebreak: {
            mode: ['css', 'legacy'],
            avoid: ['.entry', '.resume-header', '.resume-section h3']
          }
        })
        .from(exportNode)
        .save();
    } finally {
      exportHost.remove();
    }
  }

  function downloadWordResume() {
    const preview = $('resume');
    if (!preview) { alert('Resume preview is not ready yet.'); return; }
    const clone = preview.cloneNode(true);
    clone.querySelectorAll('button, .copy, [contenteditable="true"]').forEach(node => {
      if (node.hasAttribute('contenteditable')) node.removeAttribute('contenteditable');
      if (node.tagName === 'BUTTON') node.remove();
    });
    const title = (clone.querySelector('.resume-header h1')?.textContent || 'CareerPro Resume')
      .trim().replace(/[^a-z0-9 -]/gi, '').replace(/\s+/g, '-').slice(0, 55) || 'CareerPro-Resume';
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + escapeHTML(title) + '</title>' +
      '<style>@page{size:A4;margin:16mm}body{font-family:Arial,sans-serif;color:#26384f;font-size:10pt;line-height:1.45}.paper{width:100%;min-height:0;margin:0;padding:0;border:0;box-shadow:none;background:#fff}.resume-header{display:block;border-bottom:2px solid #1d4d85;padding:0 0 12pt;margin:0 0 14pt}.resume-header h1{font-size:23pt;color:#12365f;margin:0 0 5pt}.pTitle{font-size:11pt;color:#4777ad;font-weight:bold;margin-bottom:6pt}.contact{font-size:8.5pt;color:#6d7a89}.resume-photo{max-width:70pt;max-height:80pt;object-fit:cover}.resume-section{margin:13pt 0;page-break-inside:avoid}.resume-section h3{font-size:9pt;letter-spacing:1pt;color:#1e528e;border-bottom:1px solid #dbe4ee;padding-bottom:4pt;margin:0 0 6pt}.resume-section p{font-size:9.5pt;line-height:1.45;white-space:pre-wrap;margin:0}.entry{margin:0 0 9pt;page-break-inside:avoid}.entry strong{font-size:9.5pt;color:#26384f}.entry .meta{font-size:8.5pt;color:#6d7d90}.entry p{font-size:9pt;line-height:1.4}.template-modern .resume-header,.template-sidebar .resume-header,.template-fresher .resume-header{background:#fff!important;color:#12365f!important;padding:0 0 12pt!important;margin:0 0 14pt!important}.template-modern .resume-header h1,.template-modern .pTitle,.template-modern .contact,.template-fresher .resume-header h1,.template-fresher .pTitle{color:#12365f!important}.template-sidebar{border-left:5pt solid #183e69;padding-left:12pt}.template-executive .resume-header{text-align:center}.resume-section{break-inside:avoid}</style></head><body>' +
      clone.outerHTML + '</body></html>';
    const blob = new Blob([html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = title + '.doc';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // BUTTONS
  $('download')?.addEventListener('click', async () => {
    const tier = planTier(careerEntitlements?.planCode);
    if (!isFreeDownloadAdmin && (tier < 1 || careerEntitlements?.pdf_word_download !== true)) {
      alert('PDF and Word downloads are included with active Starter, Professional and Premium memberships. Please sign in and check your active subscription.');
      return;
    }
    const button = $('download');
    const format = $('downloadFormat')?.value || 'pdf';
    const originalText = button?.textContent || 'Download resume';
    if (button) {
      button.disabled = true;
      button.textContent = format === 'word' ? 'Preparing Word file…' : 'Generating PDF…';
    }
    try {
      if (format === 'word') downloadWordResume();
      else await downloadResumePDF();
    } catch (error) {
      console.error('CareerPro resume download failed:', error);
      alert(error?.message || 'The resume could not be downloaded. Please refresh the page and try again.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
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

  $('writeSummaryWithAI')?.addEventListener('click', writeSummaryWithAI);
  wireAIFieldButtons();
  await loadCareerEntitlements();
  await loadSavedResumes();

  // Honour a design selected from the template library.
  // Existing saved-resume data remains authoritative when an id is present.
  const requestedTemplate = new URLSearchParams(location.search).get('template');
  const validTemplates = new Set(['classic', 'modern', 'photo', 'sidebar', 'executive', 'fresher', 'executive-photo', 'minimal', 'compact', 'tech', 'creative', 'elegant', 'graduate', 'bold', 'executive-teal']);
  if (!currentResumeId && validTemplates.has(requestedTemplate)) {
    const selectedButton = document.querySelector(`.template[data-template="${requestedTemplate}"]`);
    if (selectedButton && !selectedButton.disabled) selectedButton.click();
    else if (selectedButton?.disabled) {
      message('That design is included with a paid Resume Builder plan. You can start with ATS Classic or Fresher for free.', true);
    }
  }
};

// Module scripts may finish loading after DOMContentLoaded on slower connections.
// Initialize immediately when the DOM is already ready, otherwise wait once.
const startCareerProBuilder = () => {
  initializeCareerProBuilder().catch(error => {
    console.error('CareerPro builder initialization failed:', error);
    const status = $('importResumeStatus') || $('saveMessage');
    if (status) status.textContent = 'The builder could not finish loading: ' + (error?.message || 'Please refresh the page and try again.');
  });
};
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startCareerProBuilder, { once: true });
} else {
  startCareerProBuilder();
}
