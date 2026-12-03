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
 * GET eskaerak kudeatu: aplikazioa erakutsi edo deskarga-ekintza ebatzi.
 * @param {Object} e Kontsulta-parametroak dituen GET gertaera.
 * @returns {Object} HtmlOutput edo TextOutput erantzuna.
 */
function doGet(e) {
  Session.getActiveUser();
  if (e.parameter.api === 'health') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, service: 'apps-script' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  if (e.parameter.api === 'config') {
    return ContentService
      .createTextOutput(JSON.stringify(datuOrokorrakLortu_(e.parameter.environment)))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const ekintza = e.parameter.action;

  if (!ekintza) {
    const txantiloia = HtmlService.createTemplateFromFile('index');
    txantiloia.datuOrokorrak = datuOrokorrakLortu_();

    return txantiloia
      .evaluate()
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  if (ekintza === 'download') {
    const fitxategiId = e.parameter.id;
    if (!fitxategiId) {
      return ContentService.createTextOutput('No se proporcionó id')
        .setMimeType(ContentService.MimeType.TEXT)
        .setHeader('Access-Control-Allow-Origin', '*');
    }

    try {
      const fitxategia = DriveApp.getFileById(fitxategiId);
      const edukia = fitxategia.getBlob();

      return ContentService
        .createTextOutput(edukia.getBytes())
        .setMimeType(edukia.getContentType())
        .setHeader('Access-Control-Allow-Origin', '*');
    } catch (errorea) {
      return ContentService.createTextOutput(`Error: ${errorea.message}`)
        .setMimeType(ContentService.MimeType.TEXT)
        .setHeader('Access-Control-Allow-Origin', '*');
    }
  }

  return ContentService.createTextOutput('Acción desconocida')
    .setMimeType(ContentService.MimeType.TEXT)
    .setHeader('Access-Control-Allow-Origin', '*');
}

function datuOrokorrakLortu_(ingurunea) {
  const inguruneGakoa = ingurunea === 'PROBA' ? 'PROBA' : inguruneaLortu_();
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

  if (request.action === 'health') {
    return apiJsonOutput_({
      ok: true,
      service: 'apps-script',
      method: 'POST',
      environment: 'PROBA'
    });
  }

  if (request.action === 'listBudgetsTest') {
    try {
      return apiJsonOutput_({ ok: true, data: aurrekontuakPROBALortu_() });
    } catch (error) {
      return apiJsonOutput_({
        ok: false,
        error: error && error.message ? error.message : 'Could not list PROBA budgets.'
      });
    }
  }

  if (request.action === 'getBudgetTest') {
    if (!request.data || typeof request.data !== 'object' ||
        Array.isArray(request.data) ||
        typeof request.data.id !== 'string' ||
        !request.data.id.trim()) {
      return apiJsonOutput_({ ok: false, error: 'A budget id is required.' });
    }

    try {
      return apiJsonOutput_({
        ok: true,
        data: aurrekontuDatuakPROBALortu_(request.data.id)
      });
    } catch (error) {
      return apiJsonOutput_({
        ok: false,
        error: error && error.message ? error.message : 'Could not load the PROBA budget.'
      });
    }
  }

  let documentType;
  switch (request.action) {
    case 'submitBudgetTest':
      documentType = 'aurrekontua';
      break;
    case 'submitInvoiceTest':
      documentType = 'faktura';
      break;
    case 'submitContractTest':
      documentType = 'kontratua';
      break;
    default:
      return apiJsonOutput_({ ok: false, error: 'Unknown API action.' });
  }

  if (!request.data || typeof request.data !== 'object' || Array.isArray(request.data)) {
    return apiJsonOutput_({ ok: false, error: 'Document data must be a JSON object.' });
  }

  try {
    return apiJsonOutput_({
      ok: true,
      data: submitDokumentuaIngurunean_(request.data, documentType, 'PROBA')
    });
  } catch (error) {
    return apiJsonOutput_({
      ok: false,
      error: error && error.message ? error.message : 'Test document creation failed.'
    });
  }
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

/**
 * HTML txantiloia ebaluatu eta emandako aldagaiak bertan ezartzen ditu.
 * @param {string} txantiloiIzena Luzapenik gabeko txantiloi-izena.
 * @param {Object} [parametroak={}] Txantiloian ezarri beharreko aldagaiak.
 * @returns {string} Ebaluatutako HTML edukia.
 */
function txertatu(txantiloiIzena, parametroak = {}) {
  const txantiloia = HtmlService.createTemplateFromFile(txantiloiIzena);
  Object.keys(parametroak).forEach(gakoa => {
    txantiloia[gakoa] = parametroak[gakoa];
  });

  return txantiloia.evaluate().getContent();
}
