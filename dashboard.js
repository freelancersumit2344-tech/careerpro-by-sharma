import { supabase } from './supabase-client.js';
const $ = id => document.getElementById(id);

function applyPhotoTheme(img, hero) {
  try {
    if (!img || !hero || !img.complete || !img.naturalWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = 24; canvas.height = 24;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, 24, 24);
    const pixels = ctx.getImageData(0, 0, 24, 24).data;
    let r=0,g=0,b=0,n=0;
    for(let i=0;i<pixels.length;i+=4){
      const alpha=pixels[i+3]/255;
      if(alpha<0.5) continue;
      const brightness=(pixels[i]+pixels[i+1]+pixels[i+2])/3;
      if(brightness>245 || brightness<18) continue;
      r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];n++;
    }
    if(!n) return;
    r=Math.round(r/n);g=Math.round(g/n);b=Math.round(b/n);
    // Keep neutral portraits neutral: add a subtle slate-blue undertone, not an artificial pink cast.
    const max=Math.max(r,g,b), min=Math.min(r,g,b);
    if(max-min<28){r=Math.max(0,r-7);g=Math.min(255,g+1);b=Math.min(255,b+10);}
    const mix=(a,c,t)=>Math.round(a*(1-t)+c*t);
    const hex=(rr,gg,bb)=>'#'+[rr,gg,bb].map(v=>v.toString(16).padStart(2,'0')).join('');
    const deep=hex(mix(r,10,.76),mix(g,22,.76),mix(b,40,.76));
    const primary=hex(mix(r,18,.38),mix(g,42,.38),mix(b,68,.38));
    const accent=hex(mix(r,255,.10),mix(g,255,.10),mix(b,255,.10));
    const light=hex(mix(r,255,.86),mix(g,255,.86),mix(b,255,.86));
    const ink=hex(mix(r,12,.88),mix(g,18,.88),mix(b,28,.88));
    hero.style.setProperty('--photo-deep',deep);
    hero.style.setProperty('--photo-primary',primary);
    hero.style.setProperty('--photo-accent',accent);
    hero.style.setProperty('--photo-light',light);
    hero.style.setProperty('--photo-ink',ink);
    hero.classList.add('photo-theme-ready');
  } catch (error) {
    // If browser image-security rules block pixel sampling, keep the accessible CareerPro blue theme.
  }
}


const planNames = {
  starter_monthly: 'Starter · Monthly', starter_quarterly: 'Starter · Quarterly', starter_yearly: 'Starter · Yearly',
  professional_monthly: 'Professional · Monthly', professional_quarterly: 'Professional · Quarterly', professional_yearly: 'Professional · Yearly',
  premium_monthly: 'Premium · Monthly', premium_quarterly: 'Premium · Quarterly', premium_yearly: 'Premium · Yearly'
};


const { data: { session } } = await supabase.auth.getSession();
if (!session) {
  location.href = 'auth.html?next=' + encodeURIComponent('dashboard.html');
} else {
  const metadata = session.user.user_metadata || {};
  const identity = session.user.identities?.[0]?.identity_data || {};
  const customerName = metadata.full_name || metadata.name || metadata.display_name ||
    [metadata.first_name, metadata.last_name].filter(Boolean).join(' ') ||
    identity.full_name || identity.name ||
    (session.user.email || 'Customer').split('@')[0];
  const photoUrl = metadata.avatar_url || metadata.picture || metadata.photo_url ||
    identity.avatar_url || identity.picture || identity.photo_url || '';
  $('customerName').textContent = customerName;
  $('headerCustomerName').textContent = customerName;
  $('welcome').textContent = '';
  $('welcome').hidden = true;
  const hasProfilePhoto = Boolean(photoUrl);
  $('customer-profile').classList.toggle('has-profile-photo', hasProfilePhoto);
  $('heroTitle').innerHTML = hasProfilePhoto
    ? 'Welcome back, <span id="customerName">' + safe(customerName) + '</span>'
    : 'Welcome, <span id="customerName">' + safe(customerName) + '</span>';
  $('heroEyebrow').textContent = hasProfilePhoto ? 'YOUR CAREER JOURNEY, PERSONALISED' : 'YOUR PERSONAL CAREER SPACE';
  $('heroPromise').textContent = hasProfilePhoto
    ? 'Your profile is ready. Build a standout resume or practise for your next interview with CareerPro AI.'
    : 'Build a stronger profile. Add your photo and get ready for your next opportunity.';
  const initials = customerName.trim().split(/\s+/).slice(0,2).map(part => part.charAt(0).toUpperCase()).join('') || 'CP';
  $('customerInitials').textContent = initials;
  $('headerCustomerInitials').textContent = initials;
  const workspacePhoto = $('customerPhoto');
  const hero = $('customer-profile');
  // Never display the design/demo portrait as if it belonged to the signed-in customer.
  // Until this user's own photo is verified, show their initials instead.
  workspacePhoto.hidden = true;
  $('customerInitials').hidden = false;
  const headerPhoto = $('headerCustomerPhoto');
  if (headerPhoto) headerPhoto.hidden = true;
  $('headerCustomerInitials').hidden = false;
  const setPhoto = (photo, initialsEl, url, isHero = false) => {
    if (!photo || !url) return;
    photo.addEventListener('error', () => {
      photo.hidden = true;
      if (initialsEl) initialsEl.hidden = false;
      if (isHero) hero.classList.remove('has-profile-photo');
    }, { once:true });
    if (isHero) {
      // Set CORS before src so the image can also drive the banner's colour theme.
      photo.crossOrigin = 'anonymous';
      photo.addEventListener('load', () => applyPhotoTheme(photo, hero), { once:true });
    }
    photo.src = url;
    photo.hidden = false;
    if (initialsEl) initialsEl.hidden = true;
    if (isHero) hero.classList.add('has-profile-photo');
    if (isHero && photo.complete && photo.naturalWidth) applyPhotoTheme(photo, hero);
  };
  if (photoUrl) {
    // The storage object is overwritten at the same public URL; bust browser/CDN cache after profile changes.
    const freshPhotoUrl = photoUrl + (photoUrl.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(session.user.updated_at || Date.now());
    setPhoto(workspacePhoto, $('customerInitials'), freshPhotoUrl, true);
    setPhoto($('headerCustomerPhoto'), $('headerCustomerInitials'), freshPhotoUrl);
  } else {
    // No personal photo saved: keep the generic artwork hidden and use account initials.
    workspacePhoto.hidden = true;
    $('customerInitials').hidden = false;
    if (headerPhoto) headerPhoto.hidden = true;
    $('headerCustomerInitials').hidden = false;
    hero.classList.remove('has-profile-photo');
  }
  await loadResumes();
  // Render the saved subscription immediately; remote sync must not block the dashboard.
  await loadSubscription();
  syncSubscriptionStatus()
    .then(() => loadSubscription())
    .catch(error => console.warn('Subscription refresh failed', error));
  const { data: orders, error: orderError } = await supabase
    .from('orders').select('id,amount_inr,status,created_at').eq('user_id', session.user.id).order('created_at', { ascending: false });
  if (orderError) $('orders').innerHTML = '<div class="empty-state">Order history is temporarily unavailable. Please try again later.</div>';
  else if (orders?.length) {
    $('orders').innerHTML = orders.map(o => `<div class="item"><div><strong>Order ${safe(o.id.slice(0,8))}</strong><div class="muted">₹${Number(o.amount_inr).toLocaleString('en-IN')} · ${new Date(o.created_at).toLocaleDateString()}</div></div><span>${safe(o.status)}</span></div>`).join('');
  } else $('orders').innerHTML = '<div class="empty-state">You have no purchases yet. Your completed orders will appear here.</div>';

}


async function syncSubscriptionStatus() {
  try {
    const { data, error } = await supabase.functions.invoke('sync-subscription-status', {
      body: {}
    });
    if (error) {
      console.warn('Subscription status sync did not complete', error);
      return;
    }
    console.info('Subscription status sync result', data);
  } catch (error) {
    console.warn('Subscription status sync failed', error);
  }
}

async function loadSubscription() {
  const planName = $('member-plan-name');
  const statusPill = $('member-status-pill');
  const startDateEl = $('member-start-date');
  const endDateEl = $('member-end-date');
  const creditCount = $('member-credit-count');
  const creditNote = $('member-credit-note');
  const renewalNote = $('member-renewal-note');
  const dateText = value => value ? new Date(value).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }) : '—';

  if ((session.user.email || '').toLowerCase() === 'freelancersumit2344@gmail.com') {
    $('subscription-panel')?.querySelector('a[href="pricing.html"]')?.remove();
    planName.textContent = 'Administrator · Unlimited Access';
    statusPill.textContent = 'Admin access';
    statusPill.classList.remove('inactive');
    startDateEl.textContent = 'No plan required';
    endDateEl.textContent = 'No expiry';
    creditCount.textContent = 'Unlimited';
    creditNote.textContent = 'Administrator account: all CareerPro features are available without purchasing a membership.';
    renewalNote.textContent = 'Admin access is complimentary and does not require a subscription or renewal.';
    return;
  }

  const { data: subscriptions, error } = await supabase
    .from('careerpro_subscriptions')
    .select('plan_code,status,current_period_start,current_period_end,access_starts_at,access_ends_at,created_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    planName.textContent = 'Membership unavailable';
    statusPill.textContent = 'Unable to load';
    statusPill.classList.add('inactive');
    creditCount.textContent = '—';
    creditNote.textContent = 'We could not load your score allowance. Please refresh later.';
    return;
  }
  const now = Date.now();
  const validSubscriptions = (subscriptions || []).filter(item => {
    if (item.status !== 'active') return false;
    const starts = item.access_starts_at || item.current_period_start;
    const ends = item.access_ends_at || item.current_period_end;
    return (!starts || new Date(starts).getTime() <= now) &&
      (!ends || new Date(ends).getTime() > now);
  });
  const data = validSubscriptions[0] || (subscriptions || [])[0] || null;
  if (!data) {
    planName.textContent = 'No active membership';
    statusPill.textContent = 'Free account';
    statusPill.classList.add('inactive');
    startDateEl.textContent = '—';
    endDateEl.textContent = '—';
    creditCount.textContent = '0';
    creditNote.textContent = 'Choose a CareerPro plan to access the paid monthly ATS Checker and AI Resume Scorer allowance. One free ATS check may be available once per registered customer.';
    renewalNote.textContent = 'No paid membership is active. Choose a plan whenever you are ready.';
    return;
  }

  const { data: plan, error: planError } = await supabase
    .from('careerpro_plans')
    .select('plan_name,feature_limits')
    .eq('plan_code', data.plan_code)
    .maybeSingle();

  const name = (plan && plan.plan_name) || planNames[data.plan_code] || data.plan_code;
  const accessStart = data.access_starts_at || data.current_period_start;
  const accessEnd = data.access_ends_at || data.current_period_end;
  const active = data.status === 'active' &&
    (!accessStart || new Date(accessStart).getTime() <= now) &&
    (!accessEnd || new Date(accessEnd).getTime() > now);
  const startDate = data.access_starts_at || data.current_period_start;
  const endDate = data.access_ends_at || data.current_period_end;
  planName.textContent = name;
  statusPill.textContent = active ? '● Active' : data.status;
  statusPill.classList.toggle('inactive', !active);
  startDateEl.textContent = dateText(startDate);
  endDateEl.textContent = dateText(endDate);
  renewalNote.textContent = active
    ? 'Your membership is active. Renew manually whenever you choose — automatic renewal is OFF.'
    : 'Your membership is not currently active. Any renewal is manual; automatic renewal is OFF.';

  const limits = plan?.feature_limits || {};
  const credits = Number(limits.ats_checks_per_month || 0);
  if (active && !planError) {
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);
    const monthKey = monthStart.getFullYear() + '-' + String(monthStart.getMonth()+1).padStart(2,'0') + '-01';
    const { data: usageRows, error: usageError } = await supabase
      .from('careerpro_subscription_usage')
      .select('feature_code,usage_count')
      .eq('user_id', session.user.id)
      .eq('usage_month', monthKey)
      .in('feature_code', ['ats_check','advanced_ai']);
    if (usageError) {
      creditCount.textContent = String(credits);
      creditNote.textContent = 'ATS Checker monthly allowance. Usage details are temporarily unavailable; open Billing & Usage to retry.';
    } else {
      const used = code => (usageRows || []).filter(row => row.feature_code === code).reduce((sum,row) => sum + Number(row.usage_count || 0),0);
      creditCount.textContent = String(Math.max(0, credits - used('ats_check')));
      creditNote.textContent = 'ATS Checker credits remaining this month (' + used('ats_check') + ' of ' + credits + ' used). AI Resume Scorer usage is tracked separately under Advanced AI.';
    }
  } else {
    creditCount.textContent = '0';
    creditNote.textContent = 'Paid ATS Checker credits require an active CareerPro membership. One free ATS check may be available once per registered customer.';
  }
}


async function loadResumes() {
  const { data: resumes, error } = await supabase.from('resumes')
    .select('id,title,updated_at').eq('user_id', session.user.id).order('updated_at', { ascending: false });
  if (error) {
    $('resumeList').innerHTML = '<div class="empty-state">Your saved resumes could not be loaded. Please refresh the page and try again.</div>';
    return;
  }
  if (!resumes?.length) {
    $('resumeList').innerHTML = '<div class="empty-state"><strong>No saved resumes yet</strong><p>Create your first resume, save it to your account, and return here whenever you want to edit it.</p><a class="btn" href="resume-builder.html">Create my first resume</a></div>';
    return;
  }
  $('resumeList').innerHTML = resumes.map(r => `
    <div class="item">
      <div><strong>${safe(r.title || 'My Resume')}</strong>
        <div class="muted">Last updated: ${new Date(r.updated_at).toLocaleString()}</div>
      </div>
      <div class="item-actions">
        <a class="btn" href="resume-builder.html?id=${encodeURIComponent(r.id)}">Open / Edit</a>
        <button class="btn delete-resume" type="button" data-resume-id="${safe(r.id)}" data-resume-title="${safe(r.title || 'My Resume')}" style="background:#fff;border:1px solid #d94b4b;color:#b42318">Delete</button>
      </div>
    </div>`).join('');
}

const customerMenuButton = $('customerMenuButton');
const customerMenuPanel = $('customerMenuPanel');
customerMenuButton?.addEventListener('click', () => {
  const open = customerMenuButton.getAttribute('aria-expanded') === 'true';
  customerMenuButton.setAttribute('aria-expanded', String(!open));
  customerMenuPanel.hidden = open;
});
document.addEventListener('click', event => {
  if (!event.target.closest('#customerMenu')) {
    customerMenuPanel.hidden = true;
    customerMenuButton?.setAttribute('aria-expanded','false');
  }
});
customerMenuPanel?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  customerMenuPanel.hidden = true;
  customerMenuButton?.setAttribute('aria-expanded','false');
}));

$('resumeList').addEventListener('click', async event => {
  const button = event.target.closest('.delete-resume');
  if (!button) return;
  const id = button.dataset.resumeId;
  const title = button.dataset.resumeTitle || 'this resume';
  if (!confirm(`Delete “${title}”? This cannot be undone.`)) return;
  button.disabled = true;
  button.textContent = 'Deleting…';
  const { data: deleted, error } = await supabase.from('resumes')
    .delete()
    .eq('id', id)
    .eq('user_id', session.user.id)
    .select('id')
    .maybeSingle();
  if (error || !deleted) {
    alert(error ? `Could not delete this resume: ${error.message}` : 'This resume was not deleted. Refresh the page and try again.');
    button.disabled = false;
    button.textContent = 'Delete';
    return;
  }
  await loadResumes();
});

function safe(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

$('signout').addEventListener('click', async () => {
  await supabase.auth.signOut();
  location.href = 'auth.html';
});
