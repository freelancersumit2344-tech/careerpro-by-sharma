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
