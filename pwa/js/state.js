/**
 * Estado compartido de la aplicación EZTitan.
 * Los módulos importan este objeto para leer/escribir estado sin acoplamiento directo.
 */

export const state = {
  // Entorno
  environment: null,
  isProba: false,

  // Firebase
  currentFirebaseUser: null,
  firebaseAuth: null,
  googleProvider: null,
  firebaseSignIn: null,
  firebaseSignOut: null,

  // Referencias DOM (se rellenan en app.js)
  dom: null,

  // Caché y flags
  budgetCache: null,
  documentApiReady: false,
  authNotice: '',

  // Opciones de título del presupuesto
  budgetTitleOptions: {
    duration: false,
    equipment: false,
    windSection: false,
  },
};
