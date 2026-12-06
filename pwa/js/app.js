/**
 * EZTitan - Punto de entrada de la aplicación.
 * Conecta los módulos de auth, API, formularios, precios y UI.
 */

import { state } from './state.js';
import { initializeFirebaseAuthentication } from './auth.js';
import {
  showSection,
  setAuthStatus,
  closePdf,
  setAuthButtonEnabled,
  clearAuthenticatedUiState,
  initToast,
} from './ui.js';
import {
  submitBudget,
  submitInvoice,
  submitContract,
  openBudgetSelector,
  initRadioOptions,
} from './forms.js';
import { initAllPricePreviews } from './price.js';

// ---------- Referencias DOM ----------
state.sectionIds = [
  'mainMenu',
  'formPresupuesto',
  'submenuFactura',
  'formFaktura',
  'formContrato',
];

state.dom = {
  menuButton: document.getElementById('btnMenu'),
  budgetForm: document.getElementById('aurrekontuaForm'),
  budgetSubmitButton: document.getElementById('aurrekontua-btnSubmit'),
  budgetStatus: document.getElementById('aurrekontua-api-status'),
  invoiceForm: document.getElementById('fakturaForm'),
  invoiceSubmitButton: document.getElementById('faktura-btnSubmit'),
  invoiceStatus: document.getElementById('faktura-api-status'),
  contractForm: document.getElementById('kontratuaForm'),
  contractSubmitButton: document.getElementById('kontratua-btnSubmit'),
  contractStatus: document.getElementById('kontratua-api-status'),
  budgetSelectorButton: document.getElementById('btnDesdePresupuesto'),
  budgetSelectorModal: document.getElementById('modalSeleccionPresupuesto'),
  budgetSelectorSpinner: document.getElementById('spinnerSeleccionPresupuesto'),
  budgetSelectorList: document.getElementById('listaPresupuestos'),
  authScreen: document.getElementById('authScreen'),
  authApp: document.getElementById('authApp'),
  authStatus: document.getElementById('authStatus'),
  environmentBadge: document.getElementById('environmentBadge'),
  authUserEmail: document.getElementById('authUserEmail'),
  accountMenu: document.getElementById('accountMenu'),
  googleSignInButton: document.getElementById('googleSignInButton'),
  googleSignOutButton: document.getElementById('googleSignOutButton'),
  pdfModal: document.getElementById('pdfModal'),
  pdfFrame: document.getElementById('pdfIframe'),
};

initToast();

// ---------- Entorno ----------
const { environment } = window.EZTITAN_CONFIG;
if (environment !== 'PROBA' && environment !== 'LAN') {
  throw new Error('La configuración de EZTitan contiene un entorno no válido.');
}
state.environment = environment;
state.isProba = environment === 'PROBA';
state.dom.environmentBadge.textContent = state.isProba
  ? 'PROBA · PRUEBAS'
  : 'LAN · PRODUCCIÓN';
state.dom.environmentBadge.classList.toggle(
  'environment-badge--production',
  !state.isProba
);

// ---------- Navegación ----------
document.getElementById('btnPresupuesto').addEventListener('click', () => {
  showSection('formPresupuesto');
});
document.getElementById('btnFactura').addEventListener('click', () => {
  showSection('submenuFactura');
});
document.getElementById('btnContrato').addEventListener('click', () => {
  showSection('formContrato');
});
document.getElementById('btnDesdeCero').addEventListener('click', () => {
  import('./forms.js').then(({ resetInvoiceForm }) => {
    resetInvoiceForm();
    showSection('formFaktura');
  });
});
state.dom.budgetSelectorButton.addEventListener('click', () => {
  import('./forms.js').then(({ resetInvoiceForm }) => {
    resetInvoiceForm();
    openBudgetSelector();
  });
});
document.getElementById('cancelarSeleccionPresupuesto').addEventListener('click', () => {
  state.dom.budgetSelectorModal.classList.add('hidden');
});
state.dom.menuButton.addEventListener('click', () => {
  showSection('mainMenu');
});

// ---------- Auth ----------
state.dom.googleSignInButton.addEventListener('click', async () => {
  state.authNotice = '';
  setAuthButtonEnabled(state.dom.googleSignInButton, false);
  setAuthStatus('');
  try {
    await state.firebaseSignIn(state.firebaseAuth, state.googleProvider);
  } catch (error) {
    setAuthStatus(`Ezin izan da saioa hasi: ${error.message}`, 'error');
    setAuthButtonEnabled(state.dom.googleSignInButton, true);
  }
});

state.dom.googleSignOutButton.addEventListener('click', async () => {
  if (!state.firebaseAuth || !state.firebaseSignOut) return;
  try {
    await state.firebaseSignOut(state.firebaseAuth);
  } catch (error) {
    setAuthStatus(`Ezin izan da saioa itxi: ${error.message}`, 'error');
  }
});

document.addEventListener('click', (event) => {
  if (!state.dom.accountMenu.contains(event.target)) {
    state.dom.accountMenu.open = false;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !state.dom.accountMenu.open) return;
  state.dom.accountMenu.open = false;
  state.dom.accountMenu.querySelector('summary').focus();
});

// ---------- Formularios ----------
state.dom.budgetForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitBudget();
});

state.dom.invoiceForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitInvoice();
});

state.dom.contractForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitContract();
});

document.getElementById('kontratua-btnAddPase').addEventListener('click', (event) => {
  event.currentTarget.disabled = true;
  document.getElementById('kontratua-pase2').classList.remove('hidden');
});

document.getElementById('kontratua-btnRemovePase').addEventListener('click', () => {
  document.getElementById('kontratua-btnAddPase').disabled = false;
  document.getElementById('kontratua-pase2').classList.add('hidden');
  document.getElementById('kontratua-inicioPase2').value = '';
  document.getElementById('kontratua-finPase2').value = '';
});

// ---------- Toggle de títulos (presupuesto) ----------
function bindTitleToggle(buttonId, optionName) {
  const button = document.getElementById(buttonId);
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    state.budgetTitleOptions[optionName] = !state.budgetTitleOptions[optionName];
    button.classList.toggle('active', state.budgetTitleOptions[optionName]);
    button.setAttribute('aria-pressed', String(state.budgetTitleOptions[optionName]));
  });
}

bindTitleToggle('aurrekontua-btnIncluirIraupena', 'duration');
bindTitleToggle('aurrekontua-btnIncluirEkipoa', 'equipment');
bindTitleToggle('aurrekontua-btnIncluirHaizeak', 'windSection');

const windSectionCheckbox = document.getElementById('aurrekontua-haizeak');
const windTitleButton = document.getElementById('aurrekontua-btnIncluirHaizeak');
function updateWindTitleButton() {
  windTitleButton.disabled = !windSectionCheckbox.checked;
  if (!windSectionCheckbox.checked) {
    state.budgetTitleOptions.windSection = false;
    windTitleButton.classList.remove('active');
    windTitleButton.setAttribute('aria-pressed', 'false');
  }
}
updateWindTitleButton();
windSectionCheckbox.addEventListener('change', updateWindTitleButton);

// ---------- PDF modal ----------
document.getElementById('pdfClose').addEventListener('click', closePdf);

// ---------- Inicialización ----------
initializeFirebaseAuthentication();