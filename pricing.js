/**
 * Kalkulatu ekitaldiaren prezioak iraupenaren, ekipoaren eta gehigarrien arabera.
 */
class PrezioKalkulagailua {
  /**
   * Prezioen kalkulu-orria irakurri eta tarifak memorian gordetzen ditu.
   * @param {string} prezioOrriId Kalkulu-orriaren identifikatzailea.
   */
  constructor(prezioOrriId) {
    try {
      const kalkuluOrri = SpreadsheetApp.openById(prezioOrriId);
      const orria = kalkuluOrri.getSheetByName('2027');
      if (!orria) throw new Error('Ez da "2027" prezio-orria aurkitu.');

      const errenkadaKopurua = Math.max(0, orria.getLastRow() - 2);
      const errenkadak = errenkadaKopurua
        ? orria.getRange(3, 2, errenkadaKopurua, 8).getValues()
        : [];
      this.tarifak = this.tarifakErrenkadetatikEraiki(errenkadak);
    } catch (errorea) {
      console.error(`Errorea prezioak kargatzean: ${errorea.message}`);
      throw new Error(`Ezin izan dira prezioak kargatu: ${errorea.message}`);
    }
  }

  /**
   * Sheets-eko errenkadak iraupen- eta ekipo-tarifen mapetan bihurtzen ditu.
   * @param {Array<Array<*>>} errenkadak B eta I zutabeen arteko balioak.
   * @returns {{iraupenak: Object, ekipoak: Object}} Gakoen arabera antolatutako tarifak.
   */
  tarifakErrenkadetatikEraiki(errenkadak) {
    const iraupenak = {};
    const ekipoak = {};

    errenkadak.forEach(errenkada => {
      if (errenkada[0] !== '' && errenkada[0] != null) {
        iraupenak[errenkada[0]] = errenkada[1];
      }

      if (errenkada[3] !== '' && errenkada[3] != null) {
        ekipoak[errenkada[3]] = {
          baxua: errenkada[4],
          ertaina: errenkada[5],
          goikoLaneguna: errenkada[6],
          goikoAsteburua: errenkada[7]
        };
      }
    });

    return { iraupenak, ekipoak };
  }

  /**
   * Iraupenaren, ekipoaren, gehigarrien eta BEZaren prezioak kalkulatzen ditu.
   * @param {Object} datuak InprimakiIrakurleak normalizatutako datuak.
   * @returns {{iraupenarenPrezioa: number, subtotala: number, bez: number, totala: number}} Prezioen banakapena.
   */
  prezioakKalkulatu(datuak) {
    const iraupenarenPrezioa =
      this.tarifak.iraupenak[datuak.iraupena] + datuak.prezioGehigarria;
    const subtotala = datuak.gehigarriak.reduce(
      (guztira, gehigarria) => guztira + gehigarria.prezioa,
      iraupenarenPrezioa + datuak.ekipoa.prezioa
    );
    const bez = Math.ceil(subtotala * KONFIGURAZIOA.BEZ * 100) / 100;

    return {
      iraupenarenPrezioa,
      subtotala,
      bez,
      totala: subtotala + bez
    };
  }
}
