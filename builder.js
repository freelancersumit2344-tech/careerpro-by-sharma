
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://jmqkwxufvjvxwzankldy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = id => document.getElementById(id);

let photoData = '';
let currentResumeId = new URLSearchParams(location.search).get('id');

function escapeHTML(v) {
  return String(v || '').replace(/[&<>"']/g, c => ({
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
    template: document.querySelector('.template.active')?.dataset.template || 'classic'
  };
}

function fill(data = {}) {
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

async function saveResume() {
  const btn = $('saveResume');
  btn.disabled = true;

  try {
    const { data: { session }, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session) {
      message(
        'Please sign in at auth.html in another browser tab, then return here and click Save again. Your current preview will remain open.',
        true
      );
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
    message(e.message || 'Could not save your resume. Please try again.', true);
  } finally {
    btn.disabled = false;
  }
}

// LOAD CUSTOMER'S SAVED RESUMES
async function loadSavedResumes() {
  const select = $('existingResume');
  if (!select) return;

  select.innerHTML =
    '<option value="">Loading saved resumes...</option>';

  try {
    const { data: { session } } =
      await supabase.auth.getSession();

    if (!session) {
      select.innerHTML =
        '<option value="">Please sign in first</option>';
      return;
    }

    const { data, error } = await supabase
      .from('resumes')
      .select('id,title')
      .eq('user_id', session.user.id)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    select.innerHTML =
      '<option value="">Select a saved resume</option>';

    (data || []).forEach(resume => {
      const option = document.createElement('option');
      option.value = resume.id;
      option.textContent = resume.title || 'My Resume';
      select.appendChild(option);
    });

    if (!data || data.length === 0) {
      select.innerHTML =
        '<option value="">No saved resumes found</option>';
    }

  } catch (error) {
    select.innerHTML =
      '<option value="">Unable to load resumes</option>';
    console.error('Resume loading error:', error);
  }
}

// CAREERPRO ATS SCORE CHECKER
async function checkATS() {
  const button = $('checkATS');
  const resultBox = $('atsResult');
  const upload = $('atsUpload');
  const selectedResume = $('existingResume')?.value;

  if (!button || !resultBox) return;

  // Uploaded file processing will be connected in the next stage.
  if (upload?.files?.length) {
    resultBox.textContent =
      'File upload analysis is being connected. For now, please select an existing saved resume.';
    return;
  }

  const resumeId = selectedResume || currentResumeId;

  if (!resumeId) {
    resultBox.textContent =
      'Please select a saved resume or save your current resume first.';
    return;
  }

  button.disabled = true;
  resultBox.textContent = 'Analysing your resume... Please wait.';

  try {
    const { data: { session }, error } =
      await supabase.auth.getSession();

    if (error) throw error;

    if (!session) {
      throw new Error('Please sign in to check your ATS score.');
    }

    const { data, error: functionError } =
      await supabase.functions.invoke('ats-score-check', {
        body: { resume_id: resumeId }
      });

    if (functionError) throw functionError;

    if (!data || !data.success) {
      throw new Error(data?.error || 'ATS analysis failed.');
    }

    resultBox.innerHTML = `
      <h3>Your ATS Readiness Score</h3>
      <h2>${data.score}/100</h2>
      <p><strong>Rating:</strong> ${escapeHTML(data.rating)}</p>

      <h4>Section-wise Analysis</h4>
      ${data.sections.map(s => `
        <p>${escapeHTML(s.section)}:
        ${s.score}/${s.maximum_score}</p>
      `).join('')}

      <h4>Matched Keywords</h4>
      <p>${data.matched_keywords.map(escapeHTML).join(', ') || 'None'}</p>

      <h4>Missing Keywords</h4>
      <p>${data.missing_keywords.map(escapeHTML).join(', ') || 'None'}</p>

      <h4>Improvement Suggestions</h4>
      <ul>
        ${data.suggestions.map(s => `<li>${escapeHTML(s)}</li>`).join('')}
      </ul>

      <p>${escapeHTML(data.disclaimer)}</p>
    `;

  } catch (error) {
    resultBox.textContent =
      error.message || 'Unable to check ATS score. Please try again.';
  } finally {
    button.disabled = false;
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

  $('photo')?.addEventListener('change', e => {
    const f = e.target.files?.[0];

    if (!f) {
      photoData = '';
      render();
      return;
    }

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
      f.size > 5 * 1024 * 1024
    ) {
      alert('Choose a JPG, PNG or WebP image under 5 MB.');
      e.target.value = '';
      return;
    }

    const r = new FileReader();

    r.onload = () => {
      photoData = r.result;
      render();
    };

    r.readAsDataURL(f);
  });

  $('addExperience')?.addEventListener('click', () => addEntry('exp'));
  $('addEducation')?.addEventListener('click', () => addEntry('edu'));

  document.querySelectorAll('.template').forEach(b =>
    b.addEventListener('click', () => {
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

  $('download')?.addEventListener('click', () =>
    alert('Paid downloads are not active yet. Secure payment integration is required.')
  );

  $('saveResume')?.addEventListener('click', saveResume);

  $('checkATS')?.addEventListener('click', checkATS);

  // Validate upload selection while upload analysis is being connected.
  $('atsUpload')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validExtension = /\.(pdf|docx)$/i.test(file.name);

    if (!validExtension || file.size > 5 * 1024 * 1024) {
      alert('Please select a PDF or DOCX file under 5 MB.');
      e.target.value = '';
    }
  });

  if ($('year')) {
    $('year').textContent = new Date().getFullYear();
  }

  render();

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
        if ($('resumeTitle')) $('resumeTitle').value = data.title || '';
        fill(data.resume_data || {});
      }
    }
  }

  const { data: { session } } = await supabase.auth.getSession();

  if (session) {
    message(`Signed in as ${session.user.email}. You can save this resume to your account.`);
  }

  await loadSavedResumes();
});
