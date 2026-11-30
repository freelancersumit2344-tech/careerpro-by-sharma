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
  $('welcome').textContent = `Signed in as ${session.user.email}`;
  await loadResumes();
  // Render the saved subscription immediately; remote sync must not block the dashboard.
  await loadSubscription();
  syncSubscriptionStatus()
    .then(() => loadSubscription())
    .catch(error => console.warn('Subscription refresh failed', error));
  const { data: orders, error: orderError } = await supabase
    .from('orders').select('id,amount_inr,status,created_at').order('created_at', { ascending: false });
  if (orderError) $('orders').textContent = 'No order history is available yet.';
  else if (orders?.length) {
    $('orders').innerHTML = orders.map(o => `<div class="item"><div><strong>Order ${safe(o.id.slice(0,8))}</strong><div class="muted">₹${Number(o.amount_inr).toLocaleString('en-IN')} · ${new Date(o.created_at).toLocaleDateString()}</div></div><span>${safe(o.status)}</span></div>`).join('');
  }
  const requestedPlan = new URLSearchParams(location.search).get('subscribe');
  if (['career_basic','career_plus','career_pro'].includes(requestedPlan)) {
    history.replaceState({}, '', 'dashboard.html');
    await startSubscription(requestedPlan);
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
  const renewal = data.next_charge_at || data.current_period_end;
  box.textContent = `${name} · Status: ${data.status}${renewal ? ' · Next billing: ' + new Date(renewal).toLocaleDateString() : ''}`;
  if (data.status === 'active') {
    box.textContent += ' · Your subscription is active.';
  } else if (data.status === 'authenticated' || data.status === 'created' || data.status === 'pending') {
    box.textContent += ' · Waiting for Razorpay activation confirmation.';
  }
}

async function startSubscription(planCode) {
  const message = $('message');
  message.textContent = 'Preparing secure subscription checkout…';
  try {
    if (!window.Razorpay) throw new Error('Payment checkout could not load. Refresh the page and try again.');
    const { data, error } = await supabase.functions.invoke('create-subscription', {
      body: { plan_code: planCode }
    });
    if (error) throw error;
    if (!data?.subscription_id || !data?.key_id) throw new Error(data?.error || 'Could not start subscription checkout.');

    const checkout = new window.Razorpay({
      key: data.key_id,
      subscription_id: data.subscription_id,
      name: 'CareerPro by Sharma',
      description: `${planNames[planCode]} monthly subscription`,
      prefill: { email: session.user.email || '' },
      theme: { color: '#0b1f3a' },
      handler: async function (response) {
        message.textContent = 'Payment received. Verifying the payment signature…';
        const { data: verified, error: verifyError } = await supabase.functions.invoke('verify-subscription-payment', {
          body: {
            razorpay_subscription_id: response.razorpay_subscription_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          }
        });
        if (verifyError || !verified?.verified) {
          message.textContent = 'We could not confirm the payment on this page. Do not pay again. Contact CareerPro support with your payment ID.';
          console.error('Subscription payment verification failed', verifyError || verified);
          return;
        }
        message.textContent = 'Payment signature verified. Your paid features will unlock after Razorpay sends the subscription activation confirmation.';
        await loadSubscription();
      },
      modal: {
        ondismiss: function () {
          message.textContent = 'Checkout was closed. If you completed a payment, check your subscription status before trying again.';
          loadSubscription();
        }
      }
    });
    checkout.on('payment.failed', function (response) {
      message.textContent = response?.error?.description || 'Payment was not completed. You can try again later.';
    });
    checkout.open();
  } catch (error) {
    message.textContent = error.message || 'Unable to start subscription checkout.';
  }
}

document.querySelectorAll('[data-plan]').forEach(button => {
  button.addEventListener('click', () => startSubscription(button.dataset.plan));
});

async function loadResumes() {
  const { data: resumes, error } = await supabase.from('resumes')
    .select('id,title,updated_at').order('updated_at', { ascending: false });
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
