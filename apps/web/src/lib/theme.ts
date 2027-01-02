/** Runs before the first paint, so nobody who chose light sees a dark flash. Dark is the default. */
export const themeScript = `try{if(localStorage.getItem("vorynto-theme")==="light")document.documentElement.dataset.theme="light"}catch{}`;
