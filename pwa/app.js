const sectionIds = [
  'mainMenu',
  'formPresupuesto',
  'submenuFactura',
  'formFaktura',
  'formContrato'
];

const menuButton = document.getElementById('btnMenu');
const budgetForm = document.getElementById('aurrekontuaForm');
const budgetSubmitButton = document.getElementById('aurrekontua-btnSubmit');
const budgetStatus = document.getElementById('aurrekontua-api-status');
const budgetTitleOptions = {
  duration: false,
  equipment: false,
  windSection: false
};
let budgetApiReady = false;

function showSection(sectionId) {
  for (const id of sectionIds) {
    document.getElementById(id).classList.toggle('hidden', id !== sectionId);
  }

  menuButton.classList.toggle('hidden', sectionId === 'mainMenu');
}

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
  showSection('formFaktura');
});
document.getElementById('btnDesdePresupuesto').addEventListener('click', () => {
  showSection('formFaktura');
});
menuButton.addEventListener('click', () => {
  showSection('mainMenu');
});

budgetForm.addEventListener('submit', event => {
  event.preventDefault();
  submitBudget();
});

function bindTitleToggle(buttonId, optionName) {
  const button = document.getElementById(buttonId);
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    budgetTitleOptions[optionName] = !budgetTitleOptions[optionName];
    button.classList.toggle('active', budgetTitleOptions[optionName]);
    button.setAttribute('aria-pressed', String(budgetTitleOptions[optionName]));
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
    budgetTitleOptions.windSection = false;
    windTitleButton.classList.remove('active');
    windTitleButton.setAttribute('aria-pressed', 'false');
  }
}
updateWindTitleButton();
windSectionCheckbox.addEventListener('change', updateWindTitleButton);

const pdfModal = document.getElementById('pdfModal');
const pdfFrame = document.getElementById('pdfIframe');
document.getElementById('pdfClose').addEventListener('click', () => {
  pdfModal.classList.add('hidden');
  pdfFrame.src = '';
});

function showPdf(url) {
  pdfFrame.src = url;
  pdfModal.classList.remove('hidden');
}

function radioValue(groupName) {
  const selected = document.querySelector(`input[name="${groupName}"]:checked`);
  return selected ? selected.value : '';
}

function renderRadioOptions(container, values, groupName, suffix = '', labels = {}) {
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

function formatDateForAppsScript(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function prepareBudgetData() {
  const prefix = 'aurrekontua-';
  const fields = Object.fromEntries(new FormData(budgetForm));
  const data = {};

  Object.entries(fields).forEach(([key, value]) => {
    const normalizedKey = key.startsWith(prefix) ? key.slice(prefix.length) : key;
    data[normalizedKey] = value;
  });

  return {
    ...data,
    dataInicio: formatDateForAppsScript(data.dataInicio),
    dataFin: formatDateForAppsScript(data.dataFin),
    iraupena: radioValue('aurrekontua-iraupena'),
    ekipoa: radioValue('aurrekontua-ekipoa'),
    incluirIraupena: budgetTitleOptions.duration,
    incluirEkipoa: budgetTitleOptions.equipment,
    incluirHaizeak: budgetTitleOptions.windSection,
    word: data.mantenerWord === 'on'
  };
}

async function postToAppsScript(payload) {
  const response = await fetch(window.EZTITAN_CONFIG.appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`Apps Script devolvió HTTP ${response.status}`);
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error('Apps Script no devolvió JSON; revisa que la implementación esté actualizada.');
  }
  if (!result || result.ok !== true) {
    throw new Error(result && result.error ? result.error : 'La operación no se completó.');
  }
  return result;
}

function addBudgetDocument(file) {
  if (!file ||
      typeof file.id !== 'string' ||
      typeof file.name !== 'string' ||
      typeof file.viewUrl !== 'string' ||
      typeof file.downloadUrl !== 'string') {
    throw new Error('Apps Script devolvió datos de documento incompletos.');
  }

  const list = document.getElementById('aurrekontuaList');
  const items = document.getElementById('aurrekontuaItems');
  const row = document.createElement('div');
  row.className = 'presupuesto-item';

  const name = document.createElement('span');
  name.className = 'presupuesto-name';
  name.textContent = file.name;

  const actions = document.createElement('div');
  actions.className = 'presupuesto-actions';

  const viewButton = document.createElement('button');
  viewButton.type = 'button';
  viewButton.className = 'pdf-action-button';
  viewButton.dataset.action = 'view';
  viewButton.textContent = 'Ikusi';
  viewButton.addEventListener('click', () => showPdf(file.viewUrl));

  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'pdf-action-button';
  downloadButton.dataset.action = 'download';
  downloadButton.textContent = 'Deskargatu';
  downloadButton.addEventListener('click', () => {
    window.open(file.downloadUrl, '_blank', 'noopener');
  });

  actions.append(viewButton, downloadButton);
  row.append(name, actions);
  items.prepend(row);
  list.classList.remove('hidden');
}

async function submitBudget() {
  if (budgetSubmitButton.disabled || !budgetForm.reportValidity()) return;

  budgetSubmitButton.disabled = true;
  budgetStatus.textContent = 'Generando presupuesto…';
  try {
    const result = await postToAppsScript({
      action: 'submitBudgetTest',
      data: prepareBudgetData()
    });
    addBudgetDocument(result.data);
    budgetStatus.textContent = '¡Presupuesto creado!';
    showPdf(result.data.viewUrl);
  } catch (error) {
    budgetStatus.textContent = `No se pudo crear el presupuesto: ${error.message}`;
  } finally {
    budgetSubmitButton.disabled = !budgetApiReady;
  }
}

function initializeBudgetPricePreview(config) {
  const data = config.prezioDatuak;
  const preview = document.getElementById('aurrekontua-prezio-aurrebista');
  const status = preview.querySelector('[data-prezio-egoera]');
  const breakdown = preview.querySelector('[data-prezio-xehetasunak]');
  const sonExtraOption = document.getElementById('aurrekontua-sonExtra');
  const sonExtraPrice = document.getElementById('aurrekontua-precioSon');

  function seasonFor(isoDate) {
    const [year, month, day] = isoDate.split('-');
    const date = new Date(`${month}/${day}/${year}`);
    const monthNumber = date.getMonth() + 1;
    const weekday = date.getDay();

    if ([4, 5, 10].includes(monthNumber)) return 'ertaina';
    if (monthNumber >= 6 && monthNumber <= 9) {
      return weekday <= 4 ? 'goikoLaneguna' : 'goikoAsteburua';
    }

    return 'baxua';
  }

  function calculate(options) {
    if (!options.date || !options.duration || !options.equipment) return null;

    const durationRate = Number(data.tarifak.iraupenak[options.duration]);
    const season = seasonFor(options.date);
    const equipmentRates = data.tarifak.ekipoak[options.equipment];
    const equipmentRate = equipmentRates && Number(equipmentRates[season]);
    const outsideNavarra = options.outsideNavarra
      ? Number(data.gehigarriak.KANPO)
      : 0;

    if (!Number.isFinite(durationRate) ||
        !Number.isFinite(equipmentRate) ||
        !Number.isFinite(outsideNavarra)) {
      throw new Error('Ez dago tarifarik hautatutako iraupen edo ekipoarentzat.');
    }

    let soundExtraPrice = 0;
    if (options.soundExtra) {
      if (String(options.soundExtraPrice).trim() === '') {
        throw new Error('Sartu sonorizazio gehigarriaren prezioa.');
      }

      soundExtraPrice = Number(options.soundExtraPrice);
      if (!Number.isFinite(soundExtraPrice) || soundExtraPrice < 0) {
        throw new Error('Sartu sonorizazio gehigarriaren prezio baliozko bat.');
      }
    }

    const extras = [];
    if (options.windSection) {
      extras.push({
        name: data.gehigarrienTestuak.HAIZEAK,
        price: Number(data.gehigarriak.HAIZEAK)
      });
    }
    if (options.dinner) {
      extras.push({
        name: data.gehigarrienTestuak.AFARIA,
        price: Number(data.gehigarriak.AFARIA)
      });
    }

    const durationTotal = durationRate + outsideNavarra;
    const subtotal = extras.reduce(
      (total, extra) => total + extra.price,
      durationTotal + soundExtraPrice + equipmentRate
    );
    const vat = Math.ceil(subtotal * data.bez * 100) / 100;

    return {
      durationTotal,
      equipmentRate,
      soundExtraPrice,
      soundExtra: options.soundExtra,
      extras,
      subtotal,
      vat,
      total: subtotal + vat
    };
  }

  function formatCurrency(amount) {
    return `${Number(amount).toFixed(2)} €`;
  }

  function update() {
    sonExtraPrice.disabled = !sonExtraOption.checked;
    sonExtraPrice.required = sonExtraOption.checked;

    const options = {
      date: document.getElementById('aurrekontua-dataInicio').value,
      duration: radioValue('aurrekontua-iraupena'),
      equipment: radioValue('aurrekontua-ekipoa'),
      windSection: document.getElementById('aurrekontua-haizeak').checked,
      dinner: document.getElementById('aurrekontua-afaria').checked,
      soundExtra: sonExtraOption.checked,
      soundExtraPrice: sonExtraPrice.value,
      outsideNavarra: document.getElementById('aurrekontua-fueraNavarra').checked
    };

    try {
      const prices = calculate(options);
      if (!prices) {
        status.textContent = 'Hautatu data, iraupena eta ekipoa prezioa kalkulatzeko.';
        breakdown.hidden = true;
        return;
      }

      preview.querySelector('[data-prezioa="iraupena"]').textContent =
        formatCurrency(prices.durationTotal);
      preview.querySelector('[data-prezioa="ekipoa"]').textContent =
        formatCurrency(prices.equipmentRate);

      const soundExtraRow = preview.querySelector('[data-son-extra-lerroa]');
      soundExtraRow.hidden = !prices.soundExtra;
      preview.querySelector('[data-prezioa="son-extra"]').textContent =
        formatCurrency(prices.soundExtraPrice);

      const extrasList = preview.querySelector('[data-prezio-gehigarriak]');
      extrasList.replaceChildren();
      prices.extras.forEach(extra => {
        const row = document.createElement('div');
        const name = document.createElement('dt');
        const price = document.createElement('dd');
        name.textContent = extra.name.split('\n')[0];
        price.textContent = formatCurrency(extra.price);
        row.append(name, price);
        extrasList.appendChild(row);
      });

      preview.querySelector('[data-prezioa="azpitotala"]').textContent =
        formatCurrency(prices.subtotal);
      preview.querySelector('[data-prezioa="bez"]').textContent =
        formatCurrency(prices.vat);
      preview.querySelector('[data-prezioa="guztira"]').textContent =
        formatCurrency(prices.total);

      status.textContent = '';
      breakdown.hidden = false;
    } catch (error) {
      status.textContent = error.message;
      breakdown.hidden = true;
    }
  }

  sonExtraOption.addEventListener('change', () => {
    if (!sonExtraOption.checked) sonExtraPrice.value = '';
    update();
  });
  budgetForm.addEventListener('input', update);
  budgetForm.addEventListener('change', update);
  update();
}

async function loadBudgetConfig() {
  const status = document.getElementById('aurrekontua-api-status');
  const url = window.EZTITAN_CONFIG.appsScriptUrl;

  try {
    const configUrl = new URL(url);
    configUrl.searchParams.set('api', 'config');
    configUrl.searchParams.set('environment', 'PROBA');
    const response = await fetch(configUrl);
    if (!response.ok) {
      throw new Error(`Apps Script devolvió HTTP ${response.status}`);
    }

    const config = await response.json();
    const priceData = config && config.prezioDatuak;
    if (!config ||
        !Array.isArray(config.iraupenak) ||
        !config.iraupenak.length ||
        !Array.isArray(config.ekipoak) ||
        !config.ekipoak.length ||
        !config.ekipoIzenak ||
        !priceData ||
        !priceData.tarifak ||
        !priceData.gehigarriak ||
        !priceData.gehigarrienTestuak ||
        !Number.isFinite(Number(priceData.bez))) {
      throw new Error('Apps Script devolvió una configuración de tarifas incompleta.');
    }

    renderRadioOptions(
      document.getElementById('aurrekontua-listaIraupenas'),
      config.iraupenak,
      'aurrekontua-iraupena',
      ' ordu'
    );
    renderRadioOptions(
      document.getElementById('aurrekontua-listaEkipoak'),
      config.ekipoak,
      'aurrekontua-ekipoa',
      '',
      config.ekipoIzenak
    );

    initializeBudgetPricePreview(config);
    status.textContent = 'Tarifas cargadas. Comprobando conexión para generar presupuestos…';
    try {
      const health = await postToAppsScript({ action: 'health' });
      if (health.service !== 'apps-script' ||
          health.method !== 'POST' ||
          health.environment !== 'PROBA') {
        throw new Error('Apps Script no confirmó el endpoint de pruebas PROBA.');
      }

      budgetApiReady = true;
      budgetSubmitButton.disabled = false;
      status.textContent = 'Tarifas y API PROBA listas. Los documentos se guardarán en las carpetas de prueba.';
    } catch (error) {
      status.textContent = `Tarifas cargadas, pero la API POST no está lista: ${error.message}`;
    }
  } catch (error) {
    status.textContent = `No se pudieron cargar las tarifas: ${error.message}`;
  }
}

loadBudgetConfig();
