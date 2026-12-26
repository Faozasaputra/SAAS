import { errorState, loading, toast } from './core/ui.js';
import { user } from './core/dom.js';
import { startNotifications } from './core/notify.js';
import { startPrefs } from './core/prefs.js';
import { startShell } from './core/shell.js';

startPrefs();
startShell();
startNotifications();
try {
  if (sessionStorage.getItem('saas-masuk')) { sessionStorage.removeItem('saas-masuk'); toast(`Anda masuk sebagai ${user.name}.`); }
} catch { /* Penyimpanan sesi diblokir. */ }

const root = document.getElementById('page');
async function open() {
  root.replaceChildren(loading());
  try {
    const page = await import(`./pages/${document.body.dataset.script}.js`);
    root.replaceChildren(...[await page.default(Number(document.body.dataset.id))].flat().filter(Boolean));
  } catch (error) {
    if (!('fields' in error)) console.error(error);
    root.replaceChildren(errorState(error, open));
  }
}
open();
