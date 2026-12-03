import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://jmqkwxufvjvxwzankldy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const form = document.getElementById('auth-form');
const loginTab = document.getElementById('login-tab');
const signupTab = document.getElementById('signup-tab');
const nameField = document.getElementById('name-field');
const fullName = document.getElementById('full-name');
const email = document.getElementById('email');
const password = document.getElementById('password');
const submitButton = document.getElementById('submit-button');
const message = document.getElementById('auth-message');
const forgotButton = document.getElementById('forgot-password');
const googleButton = document.getElementById('google-signin');
const passwordToggle = document.getElementById('password-toggle');
const authDivider = document.getElementById('auth-divider');
const forgotWrap = document.getElementById('forgot-wrap');
const authForms = document.getElementById('auth-forms');
let mode = 'login';

function showMessage(text, type = 'success') {
  message.textContent = text;
  message.className = `auth-message show ${type}`;
}

function setMode(nextMode) {
  mode = nextMode;
  loginTab.classList.toggle('active', mode === 'login');
  signupTab.classList.toggle('active', mode === 'signup');
  nameField.hidden = mode !== 'signup';
  fullName.required = mode === 'signup';
  password.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  submitButton.textContent = mode === 'signup' ? 'Create Account' : '⇥  Sign In';
  forgotWrap.hidden = mode !== 'login';
  authDivider.hidden = mode !== 'login';
  googleButton.hidden = mode !== 'login';
  message.className = 'auth-message';
}

function getDashboardUrl() {
  const params = new URLSearchParams(window.location.search);
  const plan = params.get('plan');
  const allowedPlans = ['career_basic', 'career_plus', 'career_pro'];
  if (allowedPlans.includes(plan)) {
    return 'dashboard.html?subscribe=' + encodeURIComponent(plan);
  }
  const requested = params.get('next');
  // Only allow a simple same-site relative destination.
  if (requested && /^[a-zA-Z0-9_-]+\.html$/.test(requested)) return requested;
  return 'dashboard.html';
}

async function goToDashboard() {
  window.location.assign(new URL(getDashboardUrl(), window.location.href).href);
}

loginTab.addEventListener('click', () => setMode('login'));
signupTab.addEventListener('click', () => setMode('signup'));

passwordToggle.addEventListener('click', () => {
  const showing = password.type === 'text';
  password.type = showing ? 'password' : 'text';
  passwordToggle.setAttribute('aria-pressed', String(!showing));
  passwordToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
});

forgotButton.addEventListener('click', async () => {
  const cleanEmail = email.value.trim().toLowerCase();
  if (!cleanEmail) { showMessage('Enter your email address first. We will send a password reset link to that address.', 'error'); email.focus(); return; }
  forgotButton.disabled = true;
  try {
    const redirectTo = new URL('auth.html?reset=1', window.location.href).href;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) throw error;
    showMessage('If an account exists for this email, a password reset link has been sent. Please check your inbox.', 'success');
  } catch (error) { showMessage(error.message || 'Unable to send the reset email. Please try again.', 'error'); }
  finally { forgotButton.disabled = false; }
});

googleButton.addEventListener('click', async () => {
  googleButton.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: new URL(getDashboardUrl(), window.location.href).href }
    });
    if (error) throw error;
  } catch (error) { showMessage(error.message || 'Google sign-in is not available right now. Please use email and password.', 'error'); googleButton.disabled = false; }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  if (new URLSearchParams(window.location.search).has('reset')) {
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: password.value });
      if (updateError) throw updateError;
      showMessage('Your password has been updated. Please sign in with your new password.', 'success');
      window.history.replaceState({}, '', 'auth.html');
      setMode('login');
    } catch (updateError) {
      showMessage(updateError.message || 'Unable to update password.', 'error');
    } finally {
      submitButton.disabled = false;
    }
    return;
  }
  message.className = 'auth-message';
  try {
    const cleanEmail = email.value.trim().toLowerCase();
    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: password.value,
        options: {
          data: { full_name: fullName.value.trim() },
          emailRedirectTo: (() => {
            const redirect = new URL(`${window.location.origin}${window.location.pathname}`);
            redirect.searchParams.set('next', 'dashboard.html');
            const selectedPlan = new URLSearchParams(window.location.search).get('plan');
            if (['career_basic', 'career_plus', 'career_pro'].includes(selectedPlan)) {
              redirect.searchParams.set('plan', selectedPlan);
            }
            return redirect.href;
          })()
        }
      });
      if (error) throw error;
      if (data.session) {
        await goToDashboard();
      } else {
        showMessage('Account created. Please check your email and click the verification link. After verification, sign in to open your dashboard.');
        form.reset();
        setMode('login');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: password.value
      });
      if (error) throw error;
      await goToDashboard();
    }
  } catch (error) {
    showMessage(error.message || 'Something went wrong. Please try again.', 'error');
  } finally {
    submitButton.disabled = false;
  }
});

supabase.auth.onAuthStateChange((event, session) => {
  if (session && !new URLSearchParams(window.location.search).has('reset') && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
    // A signed-in visitor opening the login page should go straight to their dashboard.
    if (window.location.pathname.endsWith('/auth.html') || window.location.pathname.endsWith('auth.html')) {
      window.location.assign(new URL(getDashboardUrl(), window.location.href).href);
    }
  }
});

const { data: { session }, error } = await supabase.auth.getSession();
if (error) showMessage(error.message, 'error');
else if (session && new URLSearchParams(window.location.search).has('reset')) {
  document.getElementById('auth-title').textContent = 'Create a new password';
  document.querySelector('.auth-card-head p').textContent = 'Enter your new password to secure your CareerPro account.';
  setMode('login');
  submitButton.textContent = 'Update Password';
  password.autocomplete = 'new-password';
  forgotWrap.hidden = true;
  authDivider.hidden = true;
  googleButton.hidden = true;
}
else if (session) await goToDashboard();
