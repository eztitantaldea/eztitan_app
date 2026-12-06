/**
 * Sarrerako eskaerak bideratu eta dokumentuak sortzeko zerbitzuak koordinatzen ditu.
 */

/**
 * Uneko Apps Script hedapenari dagokion ingurunea itzultzen du.
 * @returns {'PROBA'|'LAN'} Konfigurazioan erabiltzen den ingurune-gakoa.
 */
function inguruneaLortu_() {
  return ScriptApp.getService().getUrl().includes('/dev') ? 'PROBA' : 'LAN';
}

/**
 * GET eskaerak kudeatu: API publiko mugatuak soilik.
 * @param {Object} e Kontsulta-parametroak dituen GET gertaera.
 * @returns {Object} JSON edo testu erantzuna.
 */
function doGet(e) {
  if (e.parameter.api === 'health') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, service: 'igor' }))
      .setMimeType(ContentService.MimeType.JSON)
  }
  if (e.parameter.api === 'config') {
    return ContentService
      .createTextOutput(JSON.stringify(datuOrokorrakLortu_(e.parameter.environment)))
      .setMimeType(ContentService.MimeType.JSON)
  }

  const ekintza = e.parameter.action;
  if (!ekintza) {
    return ContentService
      .createTextOutput('La interfaz de Apps Script está desactivada; utiliza la PWA de EZTitan.')
      .setMimeType(ContentService.MimeType.TEXT);
  }

  return ContentService.createTextOutput('Acción desconocida')
    .setMimeType(ContentService.MimeType.TEXT);
}

function datuOrokorrakLortu_(ingurunea) {
  const inguruneGakoa = ingurunea === 'PROBA' || ingurunea === 'LAN'
    ? ingurunea
    : inguruneaLortu_();
  const inguruneKonfigurazioa = KONFIGURAZIOA.INGURUNEAK[inguruneGakoa];
  const prezioKalkulagailua = new PrezioKalkulagailua(inguruneKonfigurazioa.PREZIO_ORRI_ID);

  return {
    iraupenak: Object.keys(prezioKalkulagailua.tarifak.iraupenak),
    ekipoak: Object.keys(prezioKalkulagailua.tarifak.ekipoak),
    ekipoIzenak: KONFIGURAZIOA.TESTUAK.EKIPOA.IZENBURUA,
    prezioDatuak: {
      tarifak: prezioKalkulagailua.tarifak,
      gehigarriak: KONFIGURAZIOA.GEHIGARRIAK,
      gehigarrienTestuak: KONFIGURAZIOA.TESTUAK.GEHIGARRIAK,
      bez: KONFIGURAZIOA.BEZ
    }
  };
}

function doPost(e) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') {
    return apiJsonOutput_({ ok: false, error: 'Request body is required.' });
  }

  let request;
  try {
    request = JSON.parse(e.postData.contents);
  } catch (error) {
    return apiJsonOutput_({ ok: false, error: 'Request body must be valid JSON.' });
  }

  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    return apiJsonOutput_({ ok: false, error: 'Request body must be a JSON object.' });
  }

  let authenticatedEmail;
  try {
    authenticatedEmail = firebaseUserEmailLortu_(request.idToken);
  } catch (error) {
    return apiJsonOutput_({
      ok: false,
      error: error && error.message ? error.message : 'Authentication failed.'
    });
  }

  let environment;
  try {
    environment = apiEnvironmentLortu_(request);
  } catch (error) {
    return apiJsonOutput_({
      ok: false,
      error: error && error.message ? error.message : 'A valid environment is required.'
    });
  }

  if (request.action === 'health') {
    return apiJsonOutput_({
      ok: true,
      service: 'apps-script',
      method: 'POST',
      environment,
      authenticated: true,
      email: authenticatedEmail
    });
  }

  if (request.action === 'listBudgets' || request.action === 'listBudgetsTest') {
    const targetEnvironment = request.action === 'listBudgetsTest' ? 'PROBA' : environment;
    try {
      return apiJsonOutput_({
        ok: true,
        data: aurrekontuakInguruneanLortu_(targetEnvironment)
      });
    } catch (error) {
      return apiJsonOutput_({
        ok: false,
        error: error && error.message ? error.message : 'Could not list budgets.'
      });
    }
  }

  if (request.action === 'getBudget' || request.action === 'getBudgetTest') {
    if (!request.data || typeof request.data !== 'object' ||
        Array.isArray(request.data) ||
        typeof request.data.id !== 'string' ||
        !request.data.id.trim()) {
      return apiJsonOutput_({ ok: false, error: 'A budget id is required.' });
    }

    const targetEnvironment = request.action === 'getBudgetTest' ? 'PROBA' : environment;
    try {
      return apiJsonOutput_({
        ok: true,
        data: aurrekontuDatuakInguruneanLortu_(request.data.id, targetEnvironment)
      });
    } catch (error) {
      return apiJsonOutput_({
        ok: false,
        error: error && error.message ? error.message : 'Could not load the budget.'
      });
    }
  }

  if (request.action === 'deleteDocument') {
    if (!request.data || typeof request.data.id !== 'string' || !request.data.id.trim()) {
      return apiJsonOutput_({ ok: false, error: 'A document id is required.' });
    }
    try {
      deleteDokumentua(request.data.id);
      return apiJsonOutput_({ ok: true });
    } catch (error) {
      return apiJsonOutput_({
        ok: false,
        error: error && error.message ? error.message : 'Could not delete document.'
      });
    }
  }

  let documentType;
  switch (request.action) {
    case 'submitBudget':
    case 'submitBudgetTest':
      documentType = 'aurrekontua';
      break;
    case 'submitInvoice':
    case 'submitInvoiceTest':
      documentType = 'faktura';
      break;
    case 'submitContract':
    case 'submitContractTest':
      documentType = 'kontratua';
      break;
    default:
      return apiJsonOutput_({ ok: false, error: 'Unknown API action.' });
  }

  const targetEnvironment = request.action.endsWith('Test') ? 'PROBA' : environment;
  Logger.log(request.data)
  Logger.log(!request.data)
  Logger.log(typeof request.data !== 'object')
  Logger.log(Array.isArray(request.data)) 
  if (!request.data || typeof request.data !== 'object' || Array.isArray(request.data)) {
    return apiJsonOutput_({ ok: false, error: 'Document data must be a JSON object.' });
  }

  try {
    return apiJsonOutput_({
      ok: true,
      data: submitDokumentuaIngurunean_(request.data, documentType, targetEnvironment)
    });
  } catch (error) {
    return apiJsonOutput_({
      ok: false,
      error: error && error.message ? error.message : 'Document creation failed.'
    });
  }
}

function apiEnvironmentLortu_(request) {
  const legacyProbaActions = [
    'listBudgetsTest',
    'getBudgetTest',
    'submitBudgetTest',
    'submitInvoiceTest',
    'submitContractTest'
  ];
  if (legacyProbaActions.includes(request.action) ||
      (request.action === 'health' && request.environment === undefined)) {
    return 'PROBA';
  }
  if (request.environment === 'PROBA' || request.environment === 'LAN') {
    return request.environment;
  }
  throw new Error('Unsupported or missing environment.');
}

function firebaseUserEmailLortu_(idToken) {
  if (typeof idToken !== 'string' || !idToken.trim() || idToken.length > 10000) {
    throw new Error('Hasi saioa Google-en jarraitzeko.');
  }

  const properties = PropertiesService.getScriptProperties();
  const apiKey = properties.getProperty('FIREBASE_WEB_API_KEY');
  if (!apiKey) {
    throw new Error('Baimentzea ez dago oraindik konfiguratuta Apps Script-en.');
  }
  const allowedEmails = firebaseAllowedEmailsLortu_();

  const response = UrlFetchApp.fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ idToken }),
      muteHttpExceptions: true
    }
  );
  if (response.getResponseCode() !== 200) {
    throw new Error('Google-ren saioa ez da baliozkoa edo iraungi egin da. Hasi saioa berriro.');
  }

  let identity;
  try {
    identity = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error('Firebase-k baliozkotu gabeko identitate-erantzuna itzuli du.');
  }

  const user = identity && Array.isArray(identity.users) ? identity.users[0] : null;
  const email = user && typeof user.email === 'string'
    ? user.email.trim().toLowerCase()
    : '';
  const isGoogleUser = user &&
    Array.isArray(user.providerUserInfo) &&
    user.providerUserInfo.some(provider => provider.providerId === 'google.com');
  if (!email || user.emailVerified !== true || !isGoogleUser) {
    throw new Error('Hasi saioa Google-eko kontu baieztatu batekin.');
  }
  if (!allowedEmails.includes(email)) {
    throw new Error('Kontu hau ez dago baimendua.');
  }

  return email;
}

function firebaseAllowedEmailsLortu_() {
  const allowedEmailsValue =
    PropertiesService.getScriptProperties().getProperty('AUTHORIZED_EMAILS');
  if (!allowedEmailsValue) {
    throw new Error('Apps Script-en ez dago baimendutako konturik konfiguratuta.');
  }

  const allowedEmails = [...new Set(
    allowedEmailsValue
      .split(/[,\s;]+/)
      .map(email => email.trim().toLowerCase())
      .filter(email => email.includes('@'))
  )];
  if (!allowedEmails.length) {
    throw new Error('AUTHORIZED_EMAILS-ek ez du baliozko konturik.');
  }
  return allowedEmails;
}

function probaKarpetakErabiltzaileBaimendueiPartekatu_() {
  return inguruneKarpetakErabiltzaileBaimendueiPartekatu_('PROBA');
}

function inguruneKarpetakErabiltzaileBaimendueiPartekatu_(ingurunea) {
  const allowedEmails = firebaseAllowedEmailsLortu_();
  const environmentConfig = KONFIGURAZIOA.INGURUNEAK[ingurunea];
  if (!environmentConfig) {
    throw new Error('Unsupported document environment.');
  }
  const folders = Object.values(environmentConfig.KARPETA_ID);
  if (environmentConfig.AURREKONTUEN_INPORTAZIO_KARPETA_ID) {
    folders.push(environmentConfig.AURREKONTUEN_INPORTAZIO_KARPETA_ID);
  }
  const folderIds = [...new Set(folders.filter(Boolean))];
  folderIds.forEach(folderId => {
    const folder = DriveApp.getFolderById(folderId);
    allowedEmails.forEach(email => folder.addViewer(email));
  });
  return `Carpetas ${ingurunea} compartidas con ${allowedEmails.length} cuentas autorizadas.`;
}

function probaKarpetakPartekatu() {
  return probaKarpetakErabiltzaileBaimendueiPartekatu_();
}

function lanKarpetakPartekatu() {
  return inguruneKarpetakErabiltzaileBaimendueiPartekatu_('LAN');
}

function apiJsonOutput_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Jatorrizko inprimaki-datuetatik PDF dokumentua sortu eta estekak itzultzen ditu.
 * @param {Object} jatorrizkoDatuak Inprimakiak bidalitako gako originalak.
 * @param {string} dokumentuMota aurrekontua, faktura edo kontratua.
 * @returns {Object} Sortutako fitxategiaren identifikatzailea, izena eta estekak.
 */
function submitDokumentua(jatorrizkoDatuak, dokumentuMota) {
  return submitDokumentuaIngurunean_(
    jatorrizkoDatuak,
    dokumentuMota,
    inguruneaLortu_()
  );
}

function submitDokumentuaIngurunean_(jatorrizkoDatuak, dokumentuMota, ingurunea) {
  try {
    const inguruneKonfigurazioa = KONFIGURAZIOA.INGURUNEAK[ingurunea];
    const prezioKalkulagailua = new PrezioKalkulagailua(inguruneKonfigurazioa.PREZIO_ORRI_ID);
    const datuNormalizatuak = InprimakiIrakurlea.inprimakikoDatuakNormalizatu(
      jatorrizkoDatuak,
      prezioKalkulagailua
    );
    const prezioEmaitzak = prezioKalkulagailua.prezioakKalkulatu(datuNormalizatuak);

    return DokumentuSortzailea.dokumentuaSortu(
      inguruneKonfigurazioa,
      datuNormalizatuak,
      prezioEmaitzak,
      jatorrizkoDatuak,
      dokumentuMota
    );
  } catch (errorea) {
    Logger.log(errorea);
    throw errorea;
  }
}
