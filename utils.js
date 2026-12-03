/**
 * Funciones auxiliares reutilizables.
 * Incluye utilidades genéricas como capitalización de textos
 * y helpers comunes a todo el proyecto.
 */


const Utils = {
  /**
   * Capitaliza cada palabra y convierte el resto de sus letras a minúsculas.
   * @param {string} text Texto que se va a normalizar.
   * @returns {string} Texto capitalizado.
   */
  capitalize(text) {
    return text
      .split(" ")
      .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
      .join(" ");
  },
  
  /**
   * Formatea un importe con dos decimales y el símbolo del euro.
   * @param {number|null|undefined} value Importe que se va a mostrar.
   * @returns {string} Importe formateado o cadena vacía si no hay valor.
   */
  formatEuro(value) {
    return value != null
      ? `${Number(value).toFixed(2)} €`
      : "";
  }
};
