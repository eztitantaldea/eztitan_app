/**
 * Google Docs txantiloiak bete, PDFak sortu eta Driveko karpetak kudeatu.
 */
const DOKUMENTUKO_GEHIGARRI_KOPURU_MAXIMOA = 3;
const HIRUHILEKO_KARPETA_IZENAK = {
  1: '1er trimestre',
  2: '2o trimestre',
  3: '3er trimestre',
  4: '4o trimestre'
};

/**
 * Dokumentu motaren karpeta eta txantiloia aukeratzen ditu.
 * @param {Object} inguruneKonfigurazioa Ingurune aktiboko karpeta eta txantiloien konfigurazioa.
 * @param {Object} datuak Dokumentua sortzeko datu normalizatuak.
 * @param {string} dokumentuMota Dokumentu mota.
 * @returns {{mota: string, karpetaId: string, txantiloiId: string}} Sortzeko konfigurazioa.
 */
function dokumentuEzarpenakLortu_(inguruneKonfigurazioa, datuak, dokumentuMota) {
  const mota = typeof dokumentuMota === 'string'
    ? dokumentuMota.trim().toLowerCase()
    : '';
  let karpetaId;
  let txantiloiId;

  switch (mota) {
    case 'aurrekontua':
      karpetaId = inguruneKonfigurazioa.KARPETA_ID.AURREKONTUA;
      txantiloiId = inguruneKonfigurazioa.TXANTILOIA_ID.AURREKONTUA[datuak.ekipoa.mota];
      break;
    case 'faktura':
      karpetaId = inguruneKonfigurazioa.KARPETA_ID.FAKTURA;
      txantiloiId = inguruneKonfigurazioa.TXANTILOIA_ID.FAKTURA;
      break;
    case 'kontratua':
      karpetaId = inguruneKonfigurazioa.KARPETA_ID.KONTRATUA;
      txantiloiId = inguruneKonfigurazioa.TXANTILOIA_ID.KONTRATUA;
      break;
    default:
      throw new Error(`Dokumentu mota ezezaguna: ${dokumentuMota}`);
  }

  if (!karpetaId) {
    throw new Error(`Ez dago ${mota} dokumentuak gordetzeko karpetarik.`);
  }
  if (!txantiloiId) {
    throw new Error(`Ez dago ${mota} motarako txantiloirik.`);
  }

  return { mota, karpetaId, txantiloiId };
}

/**
 * Dokumentu-txantiloian ordezkatuko diren markatzaileak osatzen ditu.
 * @param {Object} datuak Dokumentuaren datu normalizatuak.
 * @param {Object} prezioEmaitzak Prezioen banakapena.
 * @returns {Object<string, string|number>} Markatzaileen eta balioen mapa.
 */
function dokumentuMarkatzaileakPrestatu_(datuak, prezioEmaitzak) {
  const ordezkapenTaula = {
    '{{HERRIA}}': datuak.herria,
    '{{PROBINTZIA}}': datuak.probintzia,
    '{{EGUNA}}': datuak.data.eguna,
    '{{HILABETEA}}': datuak.data.hilabetea,
    '{{MES}}': datuak.data.hilabeteaGaztelaniaz,
    '{{URTEA}}': datuak.data.urtea,
    '{{ORDUAK}}': datuak.iraupena,
    '{{EKIPOA}}': KONFIGURAZIOA.TESTUAK.EKIPOA.TAULA[datuak.ekipoa.mota],
    '{{EKIPO_PREZIOA}}': Tresnak.euroakFormateatu(datuak.ekipoa.prezioa),
    '{{IRAUPEN_PREZIOA}}': Tresnak.euroakFormateatu(prezioEmaitzak.iraupenarenPrezioa),
    '{{SUBTOTALA}}': Tresnak.euroakFormateatu(prezioEmaitzak.subtotala),
    '{{IVA}}': Tresnak.euroakFormateatu(prezioEmaitzak.bez),
    '{{TOTALA}}': Tresnak.euroakFormateatu(prezioEmaitzak.totala)
  };
  const gehigarriak = datuak.gehigarriak || [];

  for (let indizea = 0; indizea < DOKUMENTUKO_GEHIGARRI_KOPURU_MAXIMOA; indizea++) {
    const gehigarria = gehigarriak[indizea] || {};
    const zenbakia = indizea + 1;
    ordezkapenTaula[`{{GEHIGARRI_${zenbakia}}}`] = gehigarria.testua || '';
    ordezkapenTaula[`{{G_PREZIO_${zenbakia}}}`] =
      gehigarria.prezioa == null ? '' : Tresnak.euroakFormateatu(gehigarria.prezioa);
  }

  return ordezkapenTaula;
}

const DokumentuSortzailea = {
  /**
   * Dokumentuaren txantiloia bete, PDFa gorde eta haren estekak itzultzen ditu.
   * @param {Object} inguruneKonfigurazioa Ingurune aktiboko karpetak eta txantiloiak.
   * @param {Object} datuak Dokumentuaren datu normalizatuak.
   * @param {Object} prezioEmaitzak Prezioen banakapena.
   * @param {Object} jatorrizkoDatuak Inprimakitik jasotako eremuak.
   * @param {string} dokumentuMota aurrekontua, faktura edo kontratua.
   * @returns {{id: string, name: string, viewUrl: string, downloadUrl: string}} Sortutako PDFaren datuak.
   */
  dokumentuaSortu(inguruneKonfigurazioa, datuak, prezioEmaitzak, jatorrizkoDatuak, dokumentuMota) {
    const { mota, karpetaId, txantiloiId } = dokumentuEzarpenakLortu_(
      inguruneKonfigurazioa,
      datuak,
      dokumentuMota
    );
    const karpetaNagusia = DriveApp.getFolderById(karpetaId);
    const ordezkapenTaula = dokumentuMarkatzaileakPrestatu_(datuak, prezioEmaitzak);
    const fakturaBlokeoa = mota === 'faktura' ? LockService.getScriptLock() : null;
    let azkenIzena;
    let deskribapenDatuak = {};
    let helmugaKarpeta = karpetaNagusia;

    if (fakturaBlokeoa) fakturaBlokeoa.waitLock(30000);
    try {
      switch (mota) {
        case 'aurrekontua': {
          const prestaketa = this.aurrekontuaPrestatu(
            datuak,
            jatorrizkoDatuak,
            karpetaNagusia
          );
          ({ deskribapenDatuak, azkenIzena, karpeta: helmugaKarpeta } = prestaketa);
          break;
        }
        case 'faktura': {
          const prestaketa = this.fakturaPrestatu(
            jatorrizkoDatuak,
            ordezkapenTaula,
            karpetaNagusia
          );
          ({ azkenIzena, karpeta: helmugaKarpeta } = prestaketa);
          break;
        }
        case 'kontratua':
          azkenIzena = this.kontratuaPrestatu(
            ordezkapenTaula,
            jatorrizkoDatuak,
            datuak
          );
          break;
      }

      const dokumentuKopia = DriveApp.getFileById(txantiloiId)
        .makeCopy(azkenIzena, helmugaKarpeta);
      const dokumentuFitxategia = DocumentApp.openById(dokumentuKopia.getId());
      const dokumentuGorputza = dokumentuFitxategia.getBody();
      Object.entries(ordezkapenTaula).forEach(([markatzailea, balioa]) => {
        dokumentuGorputza.replaceText(
          markatzailea,
          balioa == null ? '' : String(balioa)
        );
      });
      dokumentuFitxategia.saveAndClose();

      const pdfFitxategia = helmugaKarpeta
        .createFile(dokumentuKopia.getAs(MimeType.PDF))
        .setName(`${azkenIzena}.pdf`);
      pdfFitxategia.setDescription(JSON.stringify(deskribapenDatuak));
      const pdfId = pdfFitxategia.getId();

      if (!datuak.wordDokumentuaGorde) dokumentuKopia.setTrashed(true);

      return {
        id: pdfId,
        name: azkenIzena,
        viewUrl: `https://drive.google.com/file/d/${pdfId}/preview`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${pdfId}`
      };
    } finally {
      if (fakturaBlokeoa) fakturaBlokeoa.releaseLock();
    }
  },

  /**
   * Aurrekontuaren izena, artxibo-karpeta eta gordetzeko metadatuak prestatzen ditu.
   * @param {Object} datuak Aurrekontu normalizatua.
   * @param {Object} jatorrizkoDatuak Driveko deskribapenean gordetzeko datuak.
   * @param {Object} karpetaNagusia Aurrekontuen karpeta nagusia.
   * @returns {{deskribapenDatuak: Object, azkenIzena: string, karpeta: Object}} Sortzeko datuak.
   */
  aurrekontuaPrestatu(datuak, jatorrizkoDatuak, karpetaNagusia) {
    let azkenIzena = datuak.dokumentuIzena;
    if (datuak.iraupenaIzenburuan) azkenIzena += ` - ${datuak.iraupena}h`;
    if (datuak.ekipoaIzenburuan) {
      azkenIzena += ` - ${KONFIGURAZIOA.TESTUAK.EKIPOA.IZENBURUA[datuak.ekipoa.mota]}`;
    }
    if (datuak.haizeakIzenburuan) azkenIzena += ' - Haizeak';

    const igorpenKarpeta = igorpenKarpetaEskuratuEdoSortu_(
      karpetaNagusia,
      datuak.data.urtea
    );
    const deskribapenDatuak = { ...jatorrizkoDatuak };

    delete deskribapenDatuak.word;
    delete deskribapenDatuak.incluirEkipoa;
    delete deskribapenDatuak.incluirHaizeak;
    delete deskribapenDatuak.incluirIraupena;

    return { deskribapenDatuak, azkenIzena, karpeta: igorpenKarpeta };
  },

  /**
   * Fakturaren zenbakia eta bezeroaren datuak txantiloi-markatzaileetan jartzen ditu.
   * @param {Object} jatorrizkoDatuak Bezeroaren eta ekitaldiaren datuak.
   * @param {Object} ordezkapenTaula Beteko diren txantiloi-markatzaileak.
   * @param {Object} karpetaNagusia Fakturen karpeta nagusia.
   * @returns {{azkenIzena: string, karpeta: Object}} Fakturaren izena eta helmuga.
   */
  fakturaPrestatu(jatorrizkoDatuak, ordezkapenTaula, karpetaNagusia) {
    const gaur = new Date();
    const eguna = String(gaur.getDate()).padStart(2, '0');
    const hilabeteZenbakia = String(gaur.getMonth() + 1).padStart(2, '0');
    const urtea = gaur.getFullYear();
    const fakturaZenbakia = hurrengoFakturaZenbakiaLortu_(karpetaNagusia);
    const { urtea: karpetaUrtea, hiruhilekoa } = urteaEtaHiruhilekoaLortu_(gaur);
    const igorpenKarpeta = igorpenKarpetaEskuratuEdoSortu_(
      karpetaNagusia,
      karpetaUrtea,
      hiruhilekoa
    );

    ordezkapenTaula['{{FAKTURA_ZBK}}'] = fakturaZenbakia;
    ordezkapenTaula['{{DATA_ESP}}'] = `${eguna}-${hilabeteZenbakia}-${urtea}`;
    ordezkapenTaula['{{DATA_EUS}}'] = `${urtea}-${hilabeteZenbakia}-${eguna}`;
    ordezkapenTaula['{{BEZEROA}}'] = jatorrizkoDatuak.bezeroa;
    ordezkapenTaula['{{IFK}}'] = jatorrizkoDatuak.ifk;
    ordezkapenTaula['{{HELBIDEA}}'] = jatorrizkoDatuak.helbidea;

    return {
      azkenIzena: `${fakturaZenbakia} ${jatorrizkoDatuak.herria}`,
      karpeta: igorpenKarpeta
    };
  },

  /**
   * Bezeroaren datuak, kontratu-data eta ordutegia txantiloian txertatzen ditu.
   * @param {Object} ordezkapenTaula Beteko diren txantiloi-markatzaileak.
   * @param {Object} jatorrizkoDatuak Bezeroaren eta paseen datuak.
   * @param {Object} datuak Ekitaldiaren datu normalizatuak.
   * @returns {string} Kontratuaren azken izena.
   */
  kontratuaPrestatu(ordezkapenTaula, jatorrizkoDatuak, datuak) {
    const gaur = new Date();
    const eguna = String(gaur.getDate());
    const hilabetea = KONFIGURAZIOA.TESTUAK.HILABETEAK.GAZTELANIA[gaur.getMonth()];
    const urtea = gaur.getFullYear();

    ordezkapenTaula['{{BEZEROA}}'] = jatorrizkoDatuak.bezeroa;
    ordezkapenTaula['{{IFK}}'] = jatorrizkoDatuak.ifk;
    ordezkapenTaula['{{HELBIDEA}}'] = jatorrizkoDatuak.helbidea;
    ordezkapenTaula['{{REPRESENTANTE}}'] = jatorrizkoDatuak.ordezkaria;
    ordezkapenTaula['{{ACTUAL_EGUNA}}'] = eguna;
    ordezkapenTaula['{{ACTUAL_MES}}'] = hilabetea;
    ordezkapenTaula['{{ACTUAL_URTEA}}'] = urtea;
    ordezkapenTaula['{{DATA}}'] =
      `${datuak.data.eguna}/${datuak.data.hila}/${datuak.data.urtea}`;
    ordezkapenTaula['{{IRAUPENA}}'] = Number(datuak.iraupena) * 60;

    const [[lehenHasiera, lehenAmaiera], [bigarrenHasiera, bigarrenAmaiera]] =
      jatorrizkoDatuak.ordutegia;
    ordezkapenTaula['{{ORDUTEGIA_TEXT}}'] = !bigarrenHasiera || !bigarrenAmaiera
      ? `desde las ${lehenHasiera}h hasta las ${lehenAmaiera}h (con un descanso de 30 minutos incluído).`
      : `desde las ${lehenHasiera}h hasta las ${lehenAmaiera}h y desde las ${bigarrenHasiera}h hasta las ${bigarrenAmaiera}h.`;

    return datuak.dokumentuIzena;
  }
};

/**
 * Urteko eta, behar denean, hiruhilekoko "Emitidos" karpeta eskuratu edo sortzen du.
 * @param {Object} karpetaNagusia Karpeta nagusia.
 * @param {string|number} urtea Urteko karpetaren izena.
 * @param {number|string} hiruhilekoa Hiruhilekoa; hutsik bada, urteko karpeta itzultzen du.
 * @returns {Object} Driveko helburuko karpeta.
 */
function igorpenKarpetaEskuratuEdoSortu_(karpetaNagusia, urtea, hiruhilekoa) {
  let igorpenKarpeta = azpikarpetaEskuratuEdoSortu_(karpetaNagusia, String(urtea));
  if (hiruhilekoa) {
    const hiruhilekoKarpetaIzena = HIRUHILEKO_KARPETA_IZENAK[hiruhilekoa];
    if (!hiruhilekoKarpetaIzena) {
      throw new Error(`Hiruhileko baliogabea: ${hiruhilekoa}`);
    }

    igorpenKarpeta = azpikarpetaEskuratuEdoSortu_(
      igorpenKarpeta,
      hiruhilekoKarpetaIzena
    );
    igorpenKarpeta = azpikarpetaEskuratuEdoSortu_(igorpenKarpeta, 'Emitidos');
  }

  return igorpenKarpeta;
}

/**
 * Izen bereko azpikarpeta bilatu edo sortzen du.
 * @param {Object} gurasoKarpeta Bilaketa egingo den Driveko karpeta.
 * @param {string} karpetaIzena Azpikarpeta-izena.
 * @returns {Object} Aurkitutako edo sortutako karpeta.
 */
function azpikarpetaEskuratuEdoSortu_(gurasoKarpeta, karpetaIzena) {
  const karpetak = gurasoKarpeta.getFoldersByName(karpetaIzena);
  return karpetak.hasNext() ? karpetak.next() : gurasoKarpeta.createFolder(karpetaIzena);
}

/**
 * Data baten urtea eta hiruhilekoa kalkulatzen ditu.
 * @param {Date} [data=new Date()] Sailkatu beharreko data.
 * @returns {{urtea: number, hiruhilekoa: number}} Urtea eta 1etik 4ra arteko hiruhilekoa.
 */
function urteaEtaHiruhilekoaLortu_(data = new Date()) {
  return {
    urtea: data.getFullYear(),
    hiruhilekoa: Math.floor(data.getMonth() / 3) + 1
  };
}

/**
 * Fitxategi-izenaren hasierako faktura-zenbakia irakurtzen du.
 * @param {string} fitxategiIzena Fitxategiaren izena.
 * @returns {number|null} Aurkitutako zenbakia edo null bat ez badator.
 */
function fakturaZenbakiaAtera_(fitxategiIzena) {
  const aurkikuntza = /^(\d{1,6})(?:\s+|\.)/.exec(fitxategiIzena);
  return aurkikuntza ? Number(aurkikuntza[1]) : null;
}

/**
 * Urte eta hiruhilekoetako "Emitidos" karpetetan dagoen zenbakirik handiena bilatzen du.
 * @param {Object} erroKarpeta Fakturen Driveko karpeta nagusia.
 * @returns {number} Aurkitutako zenbakirik handiena, fakturarik ez badago zero.
 */
function azkenFakturaZenbakiaAurkitu_(erroKarpeta) {
  let zenbakiHandiena = 0;
  const urtekoKarpetak = erroKarpeta.getFolders();

  while (urtekoKarpetak.hasNext()) {
    const hiruhilekokoKarpetak = urtekoKarpetak.next().getFolders();
    while (hiruhilekokoKarpetak.hasNext()) {
      const igorpenKarpetak = hiruhilekokoKarpetak.next().getFolders();
      while (igorpenKarpetak.hasNext()) {
        const igorpenKarpeta = igorpenKarpetak.next();
        if (igorpenKarpeta.getName() !== 'Emitidos') continue;

        const fitxategiak = igorpenKarpeta.getFiles();
        while (fitxategiak.hasNext()) {
          const zenbakia = fakturaZenbakiaAtera_(fitxategiak.next().getName());
          if (zenbakia && zenbakia > zenbakiHandiena) zenbakiHandiena = zenbakia;
        }
      }
    }
  }

  return zenbakiHandiena;
}

/**
 * Hurrengo faktura-zenbakia sei digituko kate gisa sortzen du.
 * @param {Object} karpetaNagusia Fakturen karpeta nagusia.
 * @returns {string} Zeroz betetako hurrengo faktura-zenbakia.
 */
function hurrengoFakturaZenbakiaLortu_(karpetaNagusia) {
  return String(azkenFakturaZenbakiaAurkitu_(karpetaNagusia) + 1).padStart(6, '0');
}

/** Publiko den Apps Script amaiera-puntua: fitxategia Driveko paperontzira bidaltzen du. */
function deleteDokumentua(fitxategiId) {
  return dokumentuaEzabatu_(fitxategiId);
}

/**
 * Driveko fitxategia paperontzira bidaltzen du.
 * @param {string} fitxategiId Ezabatu beharreko fitxategiaren identifikatzailea.
 * @returns {void}
 */
function dokumentuaEzabatu_(fitxategiId) {
  DriveApp.getFileById(fitxategiId).setTrashed(true);
}

/** Publiko den Apps Script amaiera-puntua: fakturatzeko aurrekontuak zerrendatzen ditu. */
function obtenerPresupuestos() {
  return aurrekontuakLortu_();
}

/**
 * Faktura bat sortzeko aurrekontuak eta aurrekontutik inportatuko diren datuak zerrendatzen ditu.
 * @returns {Array<Object>} Fitxategiaren identifikatzailea, izena eta ekitaldiaren laburpena.
 */
function aurrekontuakLortu_() {
  const aurrekontuKarpetaId =
    KONFIGURAZIOA.INGURUNEAK.LAN.AURREKONTUEN_INPORTAZIO_KARPETA_ID;
  const aurrekontuKarpeta = DriveApp.getFolderById(aurrekontuKarpetaId);
  const pdfFitxategiak = aurrekontuKarpeta.getFilesByType(MimeType.PDF);
  const aurrekontuak = [];

  while (pdfFitxategiak.hasNext()) {
    aurrekontuak.push(aurrekontuFitxategiaLaburtu_(pdfFitxategiak.next()));
  }

  return aurrekontuak;
}

/**
 * Aurrekontu-fitxategi baten inportazio-laburpena prestatzen du.
 * @param {Object} fitxategia Driveko aurrekontu PDFa.
 * @returns {Object} Fitxategiaren metadatuak eta inporta daitekeen datu-laburpena.
 */
function aurrekontuFitxategiaLaburtu_(fitxategia) {
  const aurrekontuId = fitxategia.getId();
  const oinarrizkoDatuak = {
    id: aurrekontuId,
    name: fitxategia.getName(),
    url: fitxategia.getUrl()
  };
  const deskribapena = fitxategia.getDescription();
  let jatorrizkoDatuak;

  try {
    jatorrizkoDatuak = JSON.parse(deskribapena || '');
    if (!jatorrizkoDatuak ||
        typeof jatorrizkoDatuak !== 'object' ||
        Array.isArray(jatorrizkoDatuak)) {
      throw new Error('Aurrekontuak ez du inporta daitekeen daturik.');
    }
  } catch (errorea) {
    Logger.log(
      `Ezin izan dira aurrekontuaren datuak irakurri (${aurrekontuId}): ${errorea.message}`
    );
    return { ...oinarrizkoDatuak, inportagarria: false };
  }

  const gehigarriak = [];
  if (jatorrizkoDatuak.haizeak) {
    gehigarriak.push(KONFIGURAZIOA.TESTUAK.GEHIGARRIAK.HAIZEAK.split('\n')[0]);
  }
  if (jatorrizkoDatuak.afaria) {
    gehigarriak.push(KONFIGURAZIOA.TESTUAK.GEHIGARRIAK.AFARIA.split('\n')[0]);
  }
  if (jatorrizkoDatuak.sonExtra) {
    gehigarriak.push(KONFIGURAZIOA.TESTUAK.GEHIGARRIAK.SON_EXTRA.split('\n')[0]);
  }

  return {
    ...oinarrizkoDatuak,
    inportagarria: true,
    datuak: {
      herria: jatorrizkoDatuak.herria || '',
      probintzia: jatorrizkoDatuak.probintzia || '',
      hasieraData: jatorrizkoDatuak.dataInicio || '',
      amaieraData: jatorrizkoDatuak.dataFin || '',
      iraupena: jatorrizkoDatuak.iraupena || '',
      ekipoa: KONFIGURAZIOA.TESTUAK.EKIPOA.IZENBURUA[jatorrizkoDatuak.ekipoa] ||
        jatorrizkoDatuak.ekipoa || '',
      gehigarriak
    }
  };
}

/** Publiko den Apps Script amaiera-puntua: aurrekontu baten datu gordinak irakurtzen ditu. */
function obtenerDatosPresupuesto(fitxategiId) {
  return aurrekontuDatuakLortu_(fitxategiId);
}

/**
 * Aurrekontuaren Driveko deskribapena JSONtik jatorrizko datuetara bihurtzen du.
 * @param {string} fitxategiId Aurrekontu-fitxategiaren identifikatzailea.
 * @returns {Object} Aurrekontua sortzeko erabilitako datuak.
 */
function aurrekontuDatuakLortu_(fitxategiId) {
  const karpetaId =
    KONFIGURAZIOA.INGURUNEAK.LAN.AURREKONTUEN_INPORTAZIO_KARPETA_ID;
  const fitxategiak = DriveApp.getFolderById(karpetaId).getFilesByType(MimeType.PDF);
  let fitxategia = null;
  while (fitxategiak.hasNext()) {
    const hautagaia = fitxategiak.next();
    if (hautagaia.getId() === fitxategiId) {
      fitxategia = hautagaia;
      break;
    }
  }
  if (!fitxategia) {
    throw new Error('Budget not found in the production import folder.');
  }

  const laburpena = aurrekontuFitxategiaLaburtu_(fitxategia);
  if (!aurrekontuLaburpenaInportagarriaDa_(laburpena)) {
    throw new Error('The selected production file is not an importable budget.');
  }

  const datuak = JSON.parse(fitxategia.getDescription() || '');
  if (!datuak || typeof datuak !== 'object' || Array.isArray(datuak)) {
    throw new Error('The production budget has no importable data.');
  }
  return datuak;
}

/**
 * PROBA inguruneko aurrekontuak eta haien inportazio-laburpenak itzultzen ditu.
 * @returns {Array<Object>} PROBA karpetako PDF aurrekontuen laburpenak.
 */
function aurrekontuakPROBALortu_() {
  const karpetaId = KONFIGURAZIOA.INGURUNEAK.PROBA.KARPETA_ID.AURREKONTUA;
  const karpeta = DriveApp.getFolderById(karpetaId);
  return aurrekontuPDFakKarpetaZuhaitzeanLortu_(karpeta)
    .map(aurrekontuFitxategiaLaburtu_)
    .filter(aurrekontuLaburpenaInportagarriaDa_);
}

function aurrekontuakInguruneanLortu_(ingurunea) {
  if (ingurunea === 'LAN') return aurrekontuakLortu_();
  if (ingurunea === 'PROBA') return aurrekontuakPROBALortu_();
  throw new Error('Unsupported document environment.');
}

/**
 * PROBA karpetan dagoen aurrekontu baten metadatuak bakarrik irakurtzen ditu.
 * @param {string} fitxategiId Aurrekontu-PDFaren identifikatzailea.
 * @returns {Object} Fakturan inportatzeko datu gordinak.
 */
function aurrekontuDatuakPROBALortu_(fitxategiId) {
  const karpetaId = KONFIGURAZIOA.INGURUNEAK.PROBA.KARPETA_ID.AURREKONTUA;
  const karpeta = DriveApp.getFolderById(karpetaId);
  const aurrekontuak = aurrekontuPDFakKarpetaZuhaitzeanLortu_(karpeta);
  const fitxategia = aurrekontuak.find(item => item.getId() === fitxategiId);

  if (!fitxategia) {
    throw new Error('Budget not found in the PROBA folder.');
  }

  if (!aurrekontuLaburpenaInportagarriaDa_(aurrekontuFitxategiaLaburtu_(fitxategia))) {
    throw new Error('The selected PROBA file is not an importable budget.');
  }

  const datuak = JSON.parse(fitxategia.getDescription() || '');
  if (!datuak || typeof datuak !== 'object' || Array.isArray(datuak)) {
    throw new Error('The PROBA budget has no importable data.');
  }
  return datuak;
}

function aurrekontuDatuakInguruneanLortu_(fitxategiId, ingurunea) {
  if (ingurunea === 'LAN') return aurrekontuDatuakLortu_(fitxategiId);
  if (ingurunea === 'PROBA') return aurrekontuDatuakPROBALortu_(fitxategiId);
  throw new Error('Unsupported document environment.');
}

/**
 * Aurrekontu-laburpenak fakturara ekitaldi-datuak eramateko beharrezko eremuak dituela egiaztatzen du.
 * @param {Object} laburpena Aurrekontu-fitxategiaren laburpena.
 * @returns {boolean} Aurrekontua inporta badaiteke.
 */
function aurrekontuLaburpenaInportagarriaDa_(laburpena) {
  const datuak = laburpena && laburpena.datuak;
  return Boolean(
    laburpena &&
    laburpena.inportagarria &&
    datuak &&
    datuak.hasieraData &&
    datuak.iraupena &&
    datuak.ekipoa
  );
}

/**
 * Karpeta bateko eta haren azpikarpetetako PDFak biltzen ditu.
 * @param {Object} karpeta Driveko bilatu beharreko karpeta.
 * @returns {Array<Object>} Aurkitutako PDF fitxategiak.
 */
function aurrekontuPDFakKarpetaZuhaitzeanLortu_(karpeta) {
  const fitxategiak = [];
  const pdfak = karpeta.getFilesByType(MimeType.PDF);
  while (pdfak.hasNext()) {
    fitxategiak.push(pdfak.next());
  }

  const azpikarpetak = karpeta.getFolders();
  while (azpikarpetak.hasNext()) {
    const azpikoFitxategiak =
      aurrekontuPDFakKarpetaZuhaitzeanLortu_(azpikarpetak.next());
    azpikoFitxategiak.forEach(fitxategia => fitxategiak.push(fitxategia));
  }
  return fitxategiak;
}
