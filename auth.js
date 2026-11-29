import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// The publishable key is designed for browser use. Database access is protected by RLS.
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
const accountPanel = document.getElementById('account-panel');
const accountEmail = document.getElementById('account-email');
const accountMessage = document.getElementById('account-message');
const authForms = document.getElementById('auth-forms');
let mode = 'login';

function showMessage(target, text, type='success') {
  target.textContent = text;
  target.className = `auth-message show ${type}`;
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
loginTab.addEventListener('click', () => setMode('login'));
signupTab.addEventListener('click', () => setMode('signup'));

async function showSession(session) {
  if (!session) return;
  authForms.style.display = 'none';
  accountPanel.classList.add('show');
  accountEmail.textContent = session.user.email || 'Signed-in customer';
}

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
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`
        }
      });
      if (error) throw error;
      if (data.session) {
        await showSession(data.session);
      } else {
        showMessage(message, 'Account created. Please check your email and click the verification link before signing in.');
        form.reset();
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: password.value });
      if (error) throw error;
      await showSession(data.session);
    }
  } catch (error) {
    showMessage(message, error.message || 'Something went wrong. Please try again.', 'error');
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById('signout-button').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    showMessage(accountMessage, error.message, 'error');
    return;
  }
  accountPanel.classList.remove('show');
  authForms.style.display = '';
  form.reset();
  setMode('login');
});

supabase.auth.onAuthStateChange((_event, session) => {
  if (session) showSession(session);
});
const { data: { session } } = await supabase.auth.getSession();
if (session) await showSession(session);
