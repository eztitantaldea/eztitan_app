/**
 * Google Docs txantiloiak bete, PDFak sortu eta Driveko karpetak kudeatu.
 */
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
    const dokumentuMotaTxikia = dokumentuMota.toLowerCase();
    let karpetaId;
    let txantiloiId;

    switch (dokumentuMotaTxikia) {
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

    if (!txantiloiId) throw new Error(`Ez dago ${dokumentuMota} motarako txantiloirik.`);

    let karpeta = DriveApp.getFolderById(karpetaId);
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

    const GEHIENEZKO_GEHIGARRIAK = 3;
    for (let gehigarriIndizea = 0; gehigarriIndizea < GEHIENEZKO_GEHIGARRIAK; gehigarriIndizea++) {
      const gehigarria = datuak.gehigarriak[gehigarriIndizea] || {};
      ordezkapenTaula[`{{GEHIGARRI_${gehigarriIndizea + 1}}}`] = gehigarria.testua || '';
      ordezkapenTaula[`{{G_PREZIO_${gehigarriIndizea + 1}}}`] =
        gehigarria.prezioa != null ? Tresnak.euroakFormateatu(gehigarria.prezioa) : '';
    }

    let azkenIzena;
    let deskribapenDatuak = {};
    if (dokumentuMotaTxikia === 'aurrekontua') {
      ({ deskribapenDatuak, azkenIzena, karpeta } =
        this.aurrekontuaPrestatu(datuak, jatorrizkoDatuak, karpetaId));
    } else if (dokumentuMotaTxikia === 'faktura') {
      ({ azkenIzena, karpeta } = this.fakturaPrestatu(jatorrizkoDatuak, ordezkapenTaula, karpetaId));
    } else {
      azkenIzena = this.kontratuaPrestatu(ordezkapenTaula, jatorrizkoDatuak, datuak);
    }

    const kopia = DriveApp.getFileById(txantiloiId).makeCopy(azkenIzena, karpeta);
    const dokumentuFitxategia = DocumentApp.openById(kopia.getId());
    const dokumentuGorputza = dokumentuFitxategia.getBody();
    Object.entries(ordezkapenTaula).forEach(([gakoa, balioa]) => {
      dokumentuGorputza.replaceText(gakoa, balioa || '');
    });
    dokumentuFitxategia.saveAndClose();

    const pdfFitxategia = karpeta
      .createFile(kopia.getAs(MimeType.PDF))
      .setName(`${azkenIzena}.pdf`);
    pdfFitxategia.setDescription(JSON.stringify(deskribapenDatuak));

    if (!datuak.wordDokumentuaGorde) kopia.setTrashed(true);

    return {
      id: pdfFitxategia.getId(),
      name: azkenIzena,
      viewUrl: `https://drive.google.com/file/d/${pdfFitxategia.getId()}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${pdfFitxategia.getId()}`
    };
  },

  /**
   * Aurrekontuaren izena, artxibo-karpeta eta gordetzeko metadatuak prestatzen ditu.
   * @param {Object} datuak Aurrekontu normalizatua.
   * @param {Object} jatorrizkoDatuak Driveko deskribapenean gordetzeko datuak.
   * @param {string} karpetaId Aurrekontuen karpeta nagusiaren identifikatzailea.
   * @returns {{deskribapenDatuak: Object, azkenIzena: string, karpeta: Object}} Sortzeko datuak.
   */
  aurrekontuaPrestatu(datuak, jatorrizkoDatuak, karpetaId) {
    let azkenIzena = datuak.dokumentuIzena;
    if (datuak.iraupenaIzenburuan) azkenIzena += ` - ${datuak.iraupena}h`;
    if (datuak.ekipoaIzenburuan) {
      azkenIzena += ` - ${KONFIGURAZIOA.TESTUAK.EKIPOA.IZENBURUA[datuak.ekipoa.mota]}`;
    }
    if (datuak.haizeakIzenburuan) azkenIzena += ' - Haizeak';

    const igorpenKarpeta = igorpenKarpetaEskuratuEdoSortu_(
      karpetaId,
      datuak.data.urtea,
      ''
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
   * @param {string} karpetaId Fakturen karpeta nagusiaren identifikatzailea.
   * @returns {{azkenIzena: string, karpeta: Object}} Fakturaren izena eta helmuga.
   */
  fakturaPrestatu(jatorrizkoDatuak, ordezkapenTaula, karpetaId) {
    const gaur = new Date();
    const eguna = String(gaur.getDate()).padStart(2, '0');
    const hilabeteZenbakia = String(gaur.getMonth() + 1).padStart(2, '0');
    const urtea = gaur.getFullYear();
    const fakturaZenbakia = hurrengoFakturaZenbakiaLortu_(karpetaId);
    const { urtea: karpetaUrtea, hiruhilekoa } = urteaEtaHiruhilekoaLortu_(gaur);
    const igorpenKarpeta = igorpenKarpetaEskuratuEdoSortu_(
      karpetaId,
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
 * @param {string} karpetaId Karpeta nagusiaren identifikatzailea.
 * @param {string|number} urtea Urteko karpetaren izena.
 * @param {number|string} hiruhilekoa Hiruhilekoa; hutsik bada, urteko karpeta itzultzen du.
 * @returns {Object} Driveko helburuko karpeta.
 */
function igorpenKarpetaEskuratuEdoSortu_(karpetaId, urtea, hiruhilekoa) {
  const erroKarpeta = DriveApp.getFolderById(karpetaId);
  const hiruhilekoIzenak = {
    1: '1er trimestre',
    2: '2o trimestre',
    3: '3er trimestre',
    4: '4o trimestre'
  };

  let igorpenKarpeta = azpikarpetaEskuratuEdoSortu_(erroKarpeta, String(urtea));
  if (hiruhilekoa) {
    igorpenKarpeta = azpikarpetaEskuratuEdoSortu_(
      igorpenKarpeta,
      hiruhilekoIzenak[hiruhilekoa]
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
  const aurkikuntza = fitxategiIzena.match(/^(\d{1,6})\s+/) ||
    fitxategiIzena.match(/^(\d{1,6})\./);
  return aurkikuntza ? parseInt(aurkikuntza[1], 10) : null;
}

/**
 * Urte eta hiruhilekoetako "Emitidos" karpetetan dagoen zenbakirik handiena bilatzen du.
 * @param {Object} erroKarpeta Fakturen Driveko karpeta nagusia.
 * @returns {number} Aurkitutako zenbakirik handiena, fakturarik ez badago zero.
 */
function azkenFakturaZenbakiaAurkitu_(erroKarpeta) {
  let zenbakiHandiena = 0;
  const urteKarpeta = erroKarpeta.getFolders();

  while (urteKarpeta.hasNext()) {
    const hiruhilekoKarpeta = urteKarpeta.next().getFolders();
    while (hiruhilekoKarpeta.hasNext()) {
      const azpikategoriak = hiruhilekoKarpeta.next().getFolders();
      while (azpikategoriak.hasNext()) {
        const azpikategoria = azpikategoriak.next();
        if (azpikategoria.getName() !== 'Emitidos') continue;

        const fitxategiak = azpikategoria.getFiles();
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
 * @param {string} karpetaId Fakturen karpeta nagusiaren identifikatzailea.
 * @returns {string} Zeroz betetako hurrengo faktura-zenbakia.
 */
function hurrengoFakturaZenbakiaLortu_(karpetaId) {
  const erroKarpeta = DriveApp.getFolderById(karpetaId);
  return String(azkenFakturaZenbakiaAurkitu_(erroKarpeta) + 1).padStart(6, '0');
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
  const aurrekontuKarpetaId = '1Rx0DGKlmVo1DvKwxrqprNsj4U_hno0Yf';
  const aurrekontuKarpeta = DriveApp.getFolderById(aurrekontuKarpetaId);
  const pdfFitxategiak = aurrekontuKarpeta.getFilesByType(MimeType.PDF);
  const aurrekontuak = [];

  while (pdfFitxategiak.hasNext()) {
    const fitxategia = pdfFitxategiak.next();
    const aurrekontuId = fitxategia.getId();
    const deskribapena = fitxategia.getDescription();
    let jatorrizkoDatuak;

    try {
      jatorrizkoDatuak = JSON.parse(deskribapena || '');
      if (!jatorrizkoDatuak || typeof jatorrizkoDatuak !== 'object') {
        throw new Error('Aurrekontuak ez du inporta daitekeen daturik.');
      }
    } catch (errorea) {
      Logger.log(`Ezin izan dira aurrekontuaren datuak irakurri (${aurrekontuId}): ${errorea.message}`);
      aurrekontuak.push({
        id: aurrekontuId,
        name: fitxategia.getName(),
        url: fitxategia.getUrl(),
        inportagarria: false
      });
      continue;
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

    aurrekontuak.push({
      id: aurrekontuId,
      name: fitxategia.getName(),
      url: fitxategia.getUrl(),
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
    });
  }

  return aurrekontuak;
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
  const fitxategia = DriveApp.getFileById(fitxategiId);
  return JSON.parse(fitxategia.getDescription());
}
