/**
 * Inprimakiko erantzunak dokumentuak sortzeko datu-egiturara normalizatzen ditu.
 */
const InprimakiIrakurlea = {
  /**
   * Inprimakiko datuak normalizatu eta ekipoaren denboraldiko prezioa eransten du.
   * @param {Object} inprimakiDatuak Inprimakiak bidalitako jatorrizko eremuak.
   * @param {PrezioKalkulagailua} prezioKalkulagailua Ekipoen tarifak.
   * @returns {Object} Dokumentua kalkulatzeko eta sortzeko datuak.
   */
  inprimakikoDatuakNormalizatu(inprimakiDatuak, prezioKalkulagailua) {
    const dataDatuak = Datak.datakBanatu(
      inprimakiDatuak.dataInicio,
      inprimakiDatuak.dataFin
    );
    const denboraldia = Datak.denboraldiaLortu(inprimakiDatuak.dataInicio);
    const ekipoDatuak = {
      mota: inprimakiDatuak.ekipoa,
      prezioa: prezioKalkulagailua.tarifak.ekipoak[inprimakiDatuak.ekipoa][denboraldia]
    };
    const iraupena = String(inprimakiDatuak.iraupena);
    const gehigarriak = [];
    let prezioGehigarria = 0;

    if (inprimakiDatuak.sonExtra) {
      const soinuarenPrezioGordina = inprimakiDatuak.precioSon;
      const soinuarenPrezioa = Number(soinuarenPrezioGordina);
      if (soinuarenPrezioGordina == null ||
          String(soinuarenPrezioGordina).trim() === '' ||
          !Number.isFinite(soinuarenPrezioa) || soinuarenPrezioa < 0) {
        throw new Error('Sartu sonorizazio gehigarriaren prezio baliozko bat.');
      }
      prezioGehigarria = soinuarenPrezioa;
    }

    if (inprimakiDatuak.haizeak) {
      gehigarriak.push({
        testua: KONFIGURAZIOA.TESTUAK.GEHIGARRIAK.HAIZEAK,
        prezioa: KONFIGURAZIOA.GEHIGARRIAK.HAIZEAK
      });
    }

    if (inprimakiDatuak.afaria) {
      gehigarriak.push({
        testua: KONFIGURAZIOA.TESTUAK.GEHIGARRIAK.AFARIA,
        prezioa: KONFIGURAZIOA.GEHIGARRIAK.AFARIA
      });
    }

    if (inprimakiDatuak.fueraNavarra) {
      gehigarriak.push({
        testua: KONFIGURAZIOA.TESTUAK.GEHIGARRIAK.NAFARROATIK_KANPO,
        prezioa: KONFIGURAZIOA.GEHIGARRIAK.KANPO
      });
    }

    return {
      herria: Tresnak.hitzakIzenLarrizIdatzi(inprimakiDatuak.herria),
      probintzia: Tresnak.hitzakIzenLarrizIdatzi(inprimakiDatuak.probintzia),
      iraupena,
      prezioGehigarria,
      gehigarriak,
      iraupenaIzenburuan: inprimakiDatuak.incluirIraupena,
      ekipoaIzenburuan: inprimakiDatuak.incluirEkipoa,
      haizeakIzenburuan: inprimakiDatuak.incluirHaizeak,
      dokumentuIzena: `${dataDatuak.hila}_${dataDatuak.egunaIzenburua} ${Tresnak.hitzakIzenLarrizIdatzi(inprimakiDatuak.herria)}`,
      ekipoa: ekipoDatuak,
      data: dataDatuak,
      wordDokumentuaGorde: inprimakiDatuak.word === true
    };
  }
};
