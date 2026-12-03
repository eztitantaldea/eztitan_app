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
  const ekintza = e.parameter.action;

  if (!ekintza) {
    const inguruneKonfigurazioa = KONFIGURAZIOA.INGURUNEAK[inguruneaLortu_()];
    const prezioKalkulagailua = new PrezioKalkulagailua(inguruneKonfigurazioa.PREZIO_ORRI_ID);
    const txantiloia = HtmlService.createTemplateFromFile('index');
    txantiloia.datuOrokorrak = {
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

/**
 * Jatorrizko inprimaki-datuetatik PDF dokumentua sortu eta estekak itzultzen ditu.
 * @param {Object} jatorrizkoDatuak Inprimakiak bidalitako gako originalak.
 * @param {string} dokumentuMota aurrekontua, faktura edo kontratua.
 * @returns {Object} Sortutako fitxategiaren identifikatzailea, izena eta estekak.
 */
function submitDokumentua(jatorrizkoDatuak, dokumentuMota) {
  try {
    const inguruneKonfigurazioa = KONFIGURAZIOA.INGURUNEAK[inguruneaLortu_()];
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
