/**
 * Testu eta diru-kopuruetarako laguntza-funtzioak.
 */
const Tresnak = {
  /**
   * Hitz bakoitzaren lehen letra larriz idazten du.
   * @param {string} testua Normalizatu beharreko testua.
   * @returns {string} Hitz bakoitza letra larriz hasita duen testua.
   */
  hitzakIzenLarrizIdatzi(testua) {
    return testua
      .split(' ')
      .map(hitza => hitza.charAt(0).toUpperCase() + hitza.slice(1).toLowerCase())
      .join(' ');
  },

  /**
   * Zenbaki bat bi dezimalekin eta euroaren ikurrarekin formateatzen du.
   * @param {number|null|undefined} balioa Formateatu beharreko kopurua.
   * @returns {string} Kopuru formateatua edo kate hutsa baliorik ez badago.
   */
  euroakFormateatu(balioa) {
    return balioa != null ? `${Number(balioa).toFixed(2)} €` : '';
  }
};
