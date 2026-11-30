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
  submitButton.textContent = mode === 'signup' ? 'Create account' : 'Sign in';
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

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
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
  if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
    // A signed-in visitor opening the login page should go straight to their dashboard.
    if (window.location.pathname.endsWith('/auth.html') || window.location.pathname.endsWith('auth.html')) {
      window.location.assign(new URL(getDashboardUrl(), window.location.href).href);
    }
  }
});

const { data: { session }, error } = await supabase.auth.getSession();
if (error) showMessage(error.message, 'error');
else if (session) await goToDashboard();
