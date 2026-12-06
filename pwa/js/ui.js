/**
 * Helpers de DOM y UI. Funciones puras de manipulación de interfaz
 * sin lógica de negocio ni llamadas de red.
 */

import { state } from './state.js';
import { postToAppsScript } from './api.js';

export function setAuthStatus(message, type = 'info') {
  const el = state.dom.authStatus;
  const hasMessage = !!message;
  const prefix = type === 'error' ? '❌ ' : '';
  el.textContent = hasMessage ? prefix + message : '';
  el.classList.toggle('hidden', !hasMessage);
  el.classList.toggle('error', hasMessage && type === 'error');
  el.classList.toggle('info', hasMessage && type === 'info');
}

export function setStatusMessage(el, message) {
  el.textContent = message;
}

export function clearStatusMessages() {
  state.dom.budgetStatus.textContent = '';
  state.dom.invoiceStatus.textContent = '';
  state.dom.contractStatus.textContent = '';
}

export function showSection(sectionId) {
  for (const id of state.sectionIds) {
    document.getElementById(id).classList.toggle('hidden', id !== sectionId);
  }
  state.dom.menuButton.classList.toggle('hidden', sectionId === 'mainMenu');
}

export function showPdf(url) {
  state.dom.pdfFrame.src = url;
  state.dom.pdfModal.classList.remove('hidden');
}

export function closePdf() {
  state.dom.pdfModal.classList.add('hidden');
  state.dom.pdfFrame.src = '';
}

export function setSubmitButtonEnabled(button, enabled) {
  button.disabled = !enabled;
}

export function setAuthButtonEnabled(button, enabled) {
  button.disabled = !enabled;
  if (enabled) {
    button.classList.remove('loading');
  } else {
    button.classList.add('loading');
  }
}

/**
 * Añade un documento generado a la lista correspondiente.
 */
export function addDocument(documentType, file) {
  if (
    !file ||
    typeof file.id !== 'string' ||
    typeof file.name !== 'string' ||
    typeof file.viewUrl !== 'string' ||
    typeof file.downloadUrl !== 'string'
  ) {
    throw new Error('Apps Script devolvió datos de documento incompletos.');
  }

  const list = document.getElementById(`${documentType}List`);
  const items = document.getElementById(`${documentType}Items`);
  const classPrefix = {
    aurrekontua: 'presupuesto',
    faktura: 'faktura',
    kontratua: 'kontratua',
  }[documentType];

  const row = document.createElement('div');
  row.className = `${classPrefix}-item`;

  const name = document.createElement('span');
  name.className = `${classPrefix}-name`;
  name.textContent = file.name;

  const actions = document.createElement('div');
  actions.className = `${classPrefix}-actions`;

  const viewButton = document.createElement('button');
  viewButton.type = 'button';
  viewButton.className = 'pdf-action-button';
  viewButton.dataset.action = 'view';
  viewButton.innerHTML = '<svg class="pdf-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c-7 0-10 7-10 7s3 7 10 7 10-7 10-7-3-7-10-7zm0 12a5 5 0 110-10 5 5 0 010 10zm0-8a3 3 0 100 6 3 3 0 000-6z" fill="currentColor"/></svg>';
  viewButton.addEventListener('click', () => showPdf(file.viewUrl));

  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'pdf-action-button';
  downloadButton.dataset.action = 'download';
  downloadButton.innerHTML = '<svg class="pdf-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6V3h2zM5 19h14v2H5z" fill="currentColor"/></svg>';
  downloadButton.addEventListener('click', () => {
    window.open(file.downloadUrl, '_blank', 'noopener');
  });

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'pdf-action-button delete-action-button';
  deleteButton.dataset.action = 'delete';
  deleteButton.title = 'Ezabatu dokumentua';
  deleteButton.innerHTML = '<svg class="pdf-action-icon delete-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l-1 14H7L6 7zm3-4h6l1 2H8l1-2z" fill="currentColor"/></svg>';
  deleteButton.addEventListener('click', async () => {
    if (!confirm('Ziur zaude dokumentua ezabatu nahi duzula?')) return;
    try {
      await postToAppsScript({ action: 'deleteDocument', data: { id: file.id } });
      row.remove();
      if (!items.children.length) {
        list.classList.add('hidden');
      }
    } catch (error) {
      alert(`Ezin izan da dokumentua ezabatu: ${error.message}`);
    }
  });

  actions.append(viewButton, downloadButton, deleteButton);
  row.append(name, actions);
  items.prepend(row);
  list.classList.remove('hidden');
}

/**
 * Renderiza las opciones de presupuesto en el selector modal.
 */
export function renderBudgetOptions(budgets) {
  const spinner = state.dom.budgetSelectorSpinner;
  const list = state.dom.budgetSelectorList;
  const { isProba } = state;

  spinner.parentElement.classList.add('hidden');
  list.classList.remove('hidden');
  list.replaceChildren();

  if (!budgets.length) {
    list.textContent = isProba
      ? 'Ez da PROBA aurrekonturik aurkitu.'
      : 'Ez da aurrekonturik aurkitu.';
    return;
  }

  budgets.forEach((budget) => {
    const item = budget && typeof budget === 'object' ? budget : {};
    const details =
      item.datuak && typeof item.datuak === 'object' && !Array.isArray(item.datuak)
        ? item.datuak
        : null;
    const importable = Boolean(
      item.inportagarria &&
        details &&
        typeof item.id === 'string' &&
        item.id
    );
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-button opcion-presupuesto-selector';

    const title = document.createElement('span');
    title.className = 'opcion-presupuesto-izenburua';
    title.textContent = typeof item.name === 'string' ? item.name : 'Aurrekontua';
    button.appendChild(title);

    const summary = document.createElement('span');
    summary.className = 'opcion-presupuesto-xehetasunak';
    if (importable) {
      const location = [details.herria, details.probintzia]
        .filter(Boolean)
        .join(', ') || 'Kokapena zehaztu gabe';
      const date =
        details.hasieraData && details.amaieraData
          ? `${details.hasieraData} – ${details.amaieraData}`
          : details.hasieraData || details.amaieraData || 'Data zehaztu gabe';
      const durationAndEquipment = [
        details.iraupena ? `Iraupena: ${details.iraupena} ordu` : '',
        details.ekipoa ? `Ekipoa: ${details.ekipoa}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const extras = Array.isArray(details.gehigarriak) && details.gehigarriak.length
        ? `Gehigarriak: ${details.gehigarriak.join(', ')}`
        : 'Gehigarririk gabe';
      summary.textContent = [
        `${location} · ${date}`,
        durationAndEquipment,
        extras,
      ]
        .filter(Boolean)
        .join('\n');
      button.addEventListener('click', () => {
        import('./forms.js').then((m) => m.loadBudgetForInvoice(item.id));
      });
    } else {
      button.disabled = true;
      button.classList.add('opcion-presupuesto-ez-erabilgarria');
      summary.textContent = 'Ezin dira datuak inportatu.';
    }
    button.appendChild(summary);
    list.appendChild(button);
  });
}

export function showBudgetSelectorError(message) {
  const spinner = state.dom.budgetSelectorSpinner;
  const list = state.dom.budgetSelectorList;

  spinner.parentElement.classList.add('hidden');
  list.classList.remove('hidden');
  list.replaceChildren();

  const error = document.createElement('p');
  error.className = 'error';
  error.textContent = message;
  list.appendChild(error);
}

/**
 * Limpia el estado de la UI cuando cambia el usuario autenticado.
 */
export function clearAuthenticatedUiState() {
  state.budgetCache = null;
  state.dom.budgetSelectorModal.classList.add('hidden');
  state.dom.budgetSelectorList.replaceChildren();
  state.dom.pdfModal.classList.add('hidden');
  state.dom.pdfFrame.src = '';

  [state.dom.budgetForm, state.dom.contractForm].forEach((form) => {
    form.reset();
    form.dispatchEvent(new Event('change', { bubbles: true }));
  });
  resetInvoiceFormUI();
  document.getElementById('kontratua-pase2').classList.add('hidden');
  document.getElementById('kontratua-btnAddPase').disabled = false;

  Object.entries({
    'aurrekontua-btnIncluirIraupena': 'duration',
    'aurrekontua-btnIncluirEkipoa': 'equipment',
    'aurrekontua-btnIncluirHaizeak': 'windSection',
  }).forEach(([buttonId, option]) => {
    state.budgetTitleOptions[option] = false;
    const button = document.getElementById(buttonId);
    button.classList.remove('active');
    button.setAttribute('aria-pressed', 'false');
  });

  document.querySelectorAll('.dokumentuakItems').forEach((items) => items.replaceChildren());
  document.querySelectorAll('.dokumentuakList').forEach((list) => list.classList.add('hidden'));
}

function resetInvoiceFormUI() {
  state.dom.invoiceForm.reset();
  document.getElementById('container-faktura-dataFin').classList.add('hidden');
  document.getElementById('faktura-dataFin').disabled = true;
  state.dom.invoiceStatus.textContent = '';
  state.dom.invoiceForm.dispatchEvent(new Event('input', { bubbles: true }));
}

/* ---- Helpers de formato y radio ---- */

export function radioValue(groupName) {
  const selected = document.querySelector(`input[name="${groupName}"]:checked`);
  return selected ? selected.value : '';
}

export function selectRadioValue(groupName, value) {
  document.querySelectorAll(`input[name="${groupName}"]`).forEach((input) => {
    input.checked = input.value === String(value);
  });
}

export function formatDateForAppsScript(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function dateForInput(value) {
  if (typeof value !== 'string') return '';
  const date = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;

  const parts = date.split('/');
  if (parts.length !== 3 || parts.some((part) => !/^\d+$/.test(part))) return '';

  const day = Number(parts[0]);
  const month = Number(parts[1]);
  const year = Number(parts[2]);
  const parsedDate = new Date(year, month - 1, day);
  if (
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day
  ) {
    return '';
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatCurrency(amount) {
  return `${Number(amount).toFixed(2)} €`;
}

export function renderRadioOptions(container, values, groupName, suffix = '', labels = {}) {
  container.replaceChildren();

  values.forEach((value, index) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'radio-option secondary-text';

    const id = `${groupName}_${index}`;
    const input = document.createElement('input');
    input.type = 'radio';
    input.id = id;
    input.name = groupName;
    input.value = value;
    input.required = index === 0;

    const label = document.createElement('label');
    label.className = 'radio-option-inner';
    label.htmlFor = id;
    label.textContent = `${labels[value] || value}${suffix}`;

    wrapper.append(input, label);
    container.appendChild(wrapper);
  });
}

/* ---- Notificaciones tipo toast (pop-up superior) ---- */

export function showToast(message, type = 'loading') {
  const toast = document.getElementById('appToast');
  const messageEl = document.getElementById('toastMessage');
  const spinner = toast.querySelector('.toast-spinner');
  const closeBtn = document.getElementById('toastClose');

  // Reset de clases y estado
  toast.className = 'toast';
  toast.classList.add('show', type);

  if (type === 'loading') {
    spinner.style.display = 'block';
    closeBtn.style.display = 'none';
  } else {
    spinner.style.display = 'none';
    closeBtn.style.display = 'block';
  }

  messageEl.textContent = message;
}

export function hideToast() {
  const toast = document.getElementById('appToast');
  toast.classList.remove('show');
}

export function initToast() {
  const closeBtn = document.getElementById('toastClose');
  if (closeBtn) {
    closeBtn.addEventListener('click', hideToast);
  }
}
