// Dijalankan sebelum halaman login digambar supaya tema terakhir langsung berlaku. Setelah login, tema dibaca dari database.
try {
  const saved = localStorage.getItem('saas-tema');
  if (['terang', 'gelap', 'sistem'].includes(saved)) document.documentElement.dataset.theme = saved;
} catch { /* Penyimpanan diblokir. Tema mengikuti sistem. */ }
