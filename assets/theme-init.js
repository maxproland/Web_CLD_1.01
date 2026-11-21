/*
  Maxpro Land: theme initialiser
  Runs before the page is drawn, so a visitor who chose dark mode never sees a white flash.
  Order: saved choice, then the device setting, then light.
*/
(function () {
  var theme;
  try { theme = localStorage.getItem('mxp-theme'); } catch (error) { /* storage blocked */ }
  if (theme !== 'dark' && theme !== 'light') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = theme;
})();
