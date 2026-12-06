/**
 * Autenticación con Firebase (Google Sign-In).
 */

import { state } from './state.js';
import { postToAppsScript,loadBudgetConfig } from './api.js';

export async function initializeFirebaseAuthentication() {
  try {
    if (
      !window.EZTITAN_CONFIG.firebase ||
      window.EZTITAN_CONFIG.firebase.projectId !== 'eztitan-5c664'
    ) {
      throw new Error('La configuración de Firebase no está completa.');
    }

    const sdkBase = 'https://www.gstatic.com/firebasejs/13.4.0/';
    const [appSdk, authSdk] = await Promise.all([
      import(`${sdkBase}firebase-app.js`),
      import(`${sdkBase}firebase-auth.js`),
    ]);

    const app = appSdk.initializeApp(window.EZTITAN_CONFIG.firebase);
    state.firebaseAuth = authSdk.getAuth(app);
    state.googleProvider = new authSdk.GoogleAuthProvider();
    state.googleProvider.setCustomParameters({ prompt: 'select_account' });
    state.firebaseSignIn = authSdk.signInWithPopup;
    state.firebaseSignOut = authSdk.signOut;

    const ui = await import('./ui.js');
    ui.setAuthButtonEnabled(state.dom.googleSignInButton, false);
    ui.setAuthStatus('');

    authSdk.onAuthStateChanged(state.firebaseAuth, handleFirebaseUserChanged);
  } catch (error) {
    const ui = await import('./ui.js');
    ui.setAuthStatus(`Ezin izan da saioaren hasiera prestatu: ${error.message}`, 'error');
    ui.setAuthButtonEnabled(state.dom.googleSignInButton, true);
  }
}

async function handleFirebaseUserChanged(user) {
  const ui = await import('./ui.js');
  const forms = await import('./forms.js');

  if (!user) {
    state.currentFirebaseUser = null;
    state.documentApiReady = false;
    ui.setSubmitButtonEnabled(state.dom.budgetSubmitButton, false);
    ui.setSubmitButtonEnabled(state.dom.invoiceSubmitButton, false);
    ui.setSubmitButtonEnabled(state.dom.contractSubmitButton, false);
    ui.setSubmitButtonEnabled(state.dom.budgetSelectorButton, false);
    state.dom.authUserEmail.textContent = '';
    state.dom.accountMenu.open = false;
    state.dom.authApp.classList.add('hidden');
    state.dom.authScreen.classList.remove('hidden');
    ui.setAuthButtonEnabled(state.dom.googleSignInButton, !!state.firebaseAuth);
    forms.clearAuthenticatedUiState();
    ui.setAuthStatus(state.authNotice, 'error');
    state.authNotice = '';
    return;
  }

  if (state.currentFirebaseUser && state.currentFirebaseUser.uid !== user.uid) {
    forms.clearAuthenticatedUiState();
  }

  state.currentFirebaseUser = user;
  ui.setAuthStatus('');

  try {
    const health = await postToAppsScript({ action: 'health', data: {} });
    if (
      health.service !== 'apps-script' ||
      health.method !== 'POST' ||
      health.environment !== state.environment ||
      health.authenticated !== true ||
      typeof health.email !== 'string' ||
      health.email.toLowerCase() !== user.email.toLowerCase()
    ) {
      throw new Error('Autentikazioa ez dago erabilgarri oraindik. Kaleratu lehenik backend berria.');
    }

    state.dom.authUserEmail.textContent = user.email;
    state.dom.authScreen.classList.add('hidden');
    state.dom.authApp.classList.remove('hidden');
    ui.setAuthStatus('');
    await loadBudgetConfigAndInit();
  } catch (error) {
    state.dom.authApp.classList.add('hidden');
    state.dom.authScreen.classList.remove('hidden');
    ui.setAuthStatus(error.message, 'error');
    if (error.message.includes('ez dago baimendua')) {
      state.authNotice = error.message;
      try {
        await state.firebaseSignOut(state.firebaseAuth);
      } catch (signOutError) {
        ui.setAuthStatus(`${error.message} Ezin izan da saioa itxi: ${signOutError.message}`, 'error');
      }
    } else {
      ui.setAuthButtonEnabled(state.dom.googleSignInButton, true);
    }
  }
}

async function loadBudgetConfigAndInit() {
  const forms = await import('./forms.js');
  const price = await import('./price.js');
  const ui = await import('./ui.js');
  
  try {
    const config = await loadBudgetConfig();
    forms.initRadioOptions(config);
    price.initAllPricePreviews(config);
    state.documentApiReady = true;
    ui.setSubmitButtonEnabled(state.dom.budgetSubmitButton, true);
    ui.setSubmitButtonEnabled(state.dom.invoiceSubmitButton, true);
    ui.setSubmitButtonEnabled(state.dom.contractSubmitButton, true);
    ui.setSubmitButtonEnabled(state.dom.budgetSelectorButton, true);
    ui.clearStatusMessages();
  } catch (error) {
    state.documentApiReady = false;
    const msg = `Ezin izan dira tarifak kargatu: ${error.message}`;
    ui.setStatusMessage(state.dom.budgetStatus, msg);
    ui.setStatusMessage(state.dom.invoiceStatus, msg);
    ui.setStatusMessage(state.dom.contractStatus, msg);
  }
}

export { handleFirebaseUserChanged };
