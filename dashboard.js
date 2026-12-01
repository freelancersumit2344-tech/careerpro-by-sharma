import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase = createClient(
  'https://jmqkwxufvjvxwzankldy.supabase.co',
  'sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt'
);
const $ = id => document.getElementById(id);

const planNames = {
  career_basic: 'CareerPro Basic',
  career_plus: 'CareerPro Standard',
  career_pro: 'CareerPro Premium'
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
  $('welcome').textContent = session.user.email || '';
  const hasProfilePhoto = Boolean(photoUrl);
  $('customer-profile').classList.toggle('has-profile-photo', hasProfilePhoto);
  $('heroTitle').innerHTML = hasProfilePhoto
    ? 'Your next opportunity starts here, <span id="customerName">' + safe(customerName) + '</span>'
    : 'Welcome, <span id="customerName">' + safe(customerName) + '</span>';
  $('heroEyebrow').textContent = hasProfilePhoto ? 'YOUR CAREER JOURNEY, PERSONALISED' : 'YOUR PERSONAL CAREER SPACE';
  $('heroPromise').textContent = hasProfilePhoto
    ? 'Your profile is ready. Build a standout resume or practise for your next interview with CareerPro AI.'
    : 'Build a stronger profile. Add your photo and get ready for your next opportunity.';
  const initials = customerName.trim().split(/\s+/).slice(0,2).map(part => part.charAt(0).toUpperCase()).join('') || 'CP';
  $('customerInitials').textContent = initials;
  $('headerCustomerInitials').textContent = initials;
  if (photoUrl) {
    [['customerPhoto','customerInitials'],['headerCustomerPhoto','headerCustomerInitials']].forEach(([photoId,initialsId]) => {
      const photo = $(photoId);
      photo.addEventListener('error', () => { photo.hidden = true; $(initialsId).hidden = false; }, { once:true });
      photo.src = photoUrl;
      photo.hidden = false;
      $(initialsId).hidden = true;
    });
  }
  await loadResumes();
  // Render the saved subscription immediately; remote sync must not block the dashboard.
  await loadSubscription();
  syncSubscriptionStatus()
    .then(() => loadSubscription())
    .catch(error => console.warn('Subscription refresh failed', error));
  const { data: orders, error: orderError } = await supabase
    .from('orders').select('id,amount_inr,status,created_at').eq('user_id', session.user.id).order('created_at', { ascending: false });
  if (orderError) $('orders').textContent = 'No order history is available yet.';
  else if (orders?.length) {
    $('orders').innerHTML = orders.map(o => `<div class="item"><div><strong>Order ${safe(o.id.slice(0,8))}</strong><div class="muted">₹${Number(o.amount_inr).toLocaleString('en-IN')} · ${new Date(o.created_at).toLocaleDateString()}</div></div><span>${safe(o.status)}</span></div>`).join('');
  }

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
  const box = $('subscription-status');
  const { data, error } = await supabase
    .from('careerpro_subscriptions')
    .select('plan_code,status,current_period_end,next_charge_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    box.textContent = 'Subscription status is temporarily unavailable.';
    return;
  }
  if (!data) {
    box.textContent = 'No active subscription yet. Choose a plan to get started.';
    return;
  }
  const name = planNames[data.plan_code] || data.plan_code;
  const renewal = data.current_period_end;
  box.textContent = `${name} · Status: ${data.status}${renewal ? ' · Access ends: ' + new Date(renewal).toLocaleDateString() : ''}`;
  if (data.status === 'active') {
    box.textContent += ' · Your plan is active. Renew manually when you choose.';
  } else if (data.status === 'authenticated' || data.status === 'created' || data.status === 'pending') {
    box.textContent += ' · Payment confirmation is pending.';
  }
}


async function loadResumes() {
  const { data: resumes, error } = await supabase.from('resumes')
    .select('id,title,updated_at').eq('user_id', session.user.id).order('updated_at', { ascending: false });
  if (error) {
    $('resumeList').textContent = error.message;
    return;
  }
  if (!resumes?.length) {
    $('resumeList').textContent = 'No saved resumes yet. Create your first resume to see it here.';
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
  const { error } = await supabase.from('resumes').delete().eq('id', id).eq('user_id', session.user.id);
  if (error) {
    alert(`Could not delete this resume: ${error.message}`);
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
