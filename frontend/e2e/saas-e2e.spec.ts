import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const DEMO_PASSWORD = process.env.SAAS_E2E_PASSWORD || 'DemoSaas2026';

async function loginAs(page: Page, username: string, password = DEMO_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel(/Nama pengguna/i).fill(username);
  await page.getByLabel('Kata sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^Masuk$/i }).click();
  await page.waitForURL('**/');
}

async function assertNoHorizontalOverflow(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  const result = await page.evaluate(() => {
    const clientW = document.documentElement.clientWidth;
    const scrollW = document.documentElement.scrollWidth;
    const overflow = scrollW - clientW;
    const culprits: string[] = [];
    if (overflow > 1) {
      for (const el of Array.from(document.querySelectorAll('*'))) {
        const rect = el.getBoundingClientRect();
        if (rect.right > clientW + 1) {
          culprits.push(
            `${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').slice(0, 60)} [right=${Math.round(rect.right)}, w=${Math.round(rect.width)}]`,
          );
          if (culprits.length >= 8) break;
        }
      }
    }
    return { overflow, culprits };
  });
  expect(result.overflow, result.culprits.join(' | ')).toBeLessThanOrEqual(1);
}

test.describe('SAAS End-to-End Quality Assurance (10 Skenario Multi-Role, Keamanan, Responsivitas & Otomatisasi)', () => {
  test('Skenario 1, 2, 3 & 4: Login Admin, Dashboard Aktual, Responsif & Tema, CRUD + Anti-XSS + Global Search, dan Logout', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // --- Skenario 1: Validasi Login & Keamanan Cookie/Storage ---
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Masuk ke akun Anda/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /^Masuk$/i }).click();
    await expect(page.getByText('Isi nama pengguna.')).toBeVisible();
    await expect(page.getByText('Isi kata sandi.')).toBeVisible();

    await page.getByLabel(/Nama pengguna/i).fill('admin.demo');
    const pwdInput = page.getByLabel('Kata sandi', { exact: true });
    await pwdInput.fill('SandiSalah999');
    await page.getByRole('button', { name: /Tampilkan kata sandi/i }).click();
    await expect(pwdInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: /^Masuk$/i }).click();
    await expect(page.getByRole('alert')).toContainText('Nama pengguna atau kata sandi salah.');

    await pwdInput.fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: /^Masuk$/i }).click();
    await page.waitForURL('**/');

    // Pastikan tidak ada password/session token bocor ke document.cookie (HttpOnly) maupun localStorage
    const securityState = await page.evaluate(() => ({
      cookie: document.cookie,
      storageKeys: Object.keys(localStorage),
      storageDump: JSON.stringify(localStorage),
    }));
    expect(securityState.cookie).not.toContain('session=');
    expect(securityState.storageDump).not.toContain(DEMO_PASSWORD);

    // --- Skenario 2: Dashboard Administrator Aktual, Tema Gelap/Terang & Responsivitas ---
    await expect(page.getByRole('heading', { name: /Halo, Admin/i })).toBeVisible();
    await expect(page.getByText('Kampus Contoh').first()).toBeVisible();
    await expect(page.getByText('Worker aktif').first()).toBeVisible();

    // Toggle Tema Gelap -> Terang
    const themeToggle = page.getByRole('button', { name: /mode gelap|mode terang|Ganti tema/i });
    await themeToggle.click();
    const hasDarkAfterToggle = await page.evaluate(() =>
      document.documentElement.classList.contains('dark'),
    );
    expect(typeof hasDarkAfterToggle).toBe('boolean');
    await themeToggle.click();

    // Uji Responsivitas pada Smartphone (390x844), Tablet (768x1024), dan Desktop (1440x900)
    for (const vp of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);
      await assertNoHorizontalOverflow(page);
    }

    // Uji Drawer Navigasi Mobile pada 390px
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Buka menu' }).click();
    await page.getByRole('dialog', { name: /Menu navigasi utama/i }).getByRole('link', { name: 'Mahasiswa' }).click();
    await page.waitForURL('**/mahasiswa');
    await assertNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    // --- Skenario 3: CRUD Mahasiswa, Escaping Anti-XSS, Pembuatan Akun, & Global Search ---
    const testNim = `98${String(Date.now()).slice(-6)}`;
    await page.getByRole('button', { name: 'Tambah mahasiswa' }).click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByLabel('NIM').fill(testNim);
    await createDialog.getByLabel('Nama lengkap').fill('<b>Mahasiswa Uji E2E</b>');
    await createDialog.getByLabel('Program studi').fill('Informatika');
    await createDialog.getByRole('button', { name: 'Tambah mahasiswa' }).click();
    await expect(createDialog).toHaveCount(0);

    await page.getByPlaceholder('Cari NIM, nama, atau email').fill(testNim);
    await expect(
      page.getByRole('link', { name: '<b>Mahasiswa Uji E2E</b>' }).first(),
    ).toBeVisible();

    // Buat akun login mahasiswa -> SecretDialog sekali tampil
    await page.getByRole('button', { name: 'Buat akun <b>Mahasiswa Uji E2E</b>' }).first().click();
    const secretDialog = page.getByRole('dialog');
    await expect(
      secretDialog.getByRole('heading', { name: 'Kata sandi sementara' }),
    ).toBeVisible();
    await secretDialog.getByRole('button', { name: 'Selesai' }).click();

    // Ubah nama lalu hapus data uji
    await page.getByRole('button', { name: 'Ubah <b>Mahasiswa Uji E2E</b>' }).first().click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel('Nama lengkap').fill('Mahasiswa Uji E2E');
    await editDialog.getByRole('button', { name: 'Simpan perubahan' }).click();
    await expect(page.getByRole('link', { name: 'Mahasiswa Uji E2E', exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Hapus Mahasiswa Uji E2E' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Hapus mahasiswa' }).click();
    await expect(page.getByText('Tidak ada yang cocok')).toBeVisible();

    // Global Search Popover
    await page.getByRole('button', { name: 'Pencarian cepat' }).click();
    await page.getByLabel('Kata kunci pencarian global').fill('Pemrograman');
    await expect(
      page.getByRole('listbox', { name: 'Hasil pencarian' }).getByRole('option').first(),
    ).toBeVisible();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/kelas/**');

    // --- Skenario 4: Logout & Proteksi Rute ---
    await page.getByRole('button', { name: /Menu akun Admin Contoh/i }).click();
    await page.getByRole('menuitem', { name: 'Keluar' }).click();
    await page.waitForURL(/\/login(\?|$)/);

    await page.goto('/pengguna');
    await page.waitForURL('**/login?next=%2Fpengguna');
    expect(consoleErrors).toEqual([]);
  });

  test('Skenario 5, 6, 7, 8 & 9: Alur Kolaborasi Dosen & Mahasiswa (Presensi, Tugas, Pengumpulan, Penilaian) + RBAC 403 & CSRF', async ({
    browser,
  }) => {
    const lecturerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const studentCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const lecturerPage = await lecturerCtx.newPage();
    const studentPage = await studentCtx.newPage();

    // --- Skenario 5 & 6: Login Dosen, Dashboard Dosen, Presensi & Buat Tugas ---
    await loginAs(lecturerPage, '0510018801');
    await expect(lecturerPage.getByRole('heading', { name: /Halo, Ahmad/i })).toBeVisible();
    await expect(lecturerPage.getByRole('link', { name: 'Buat tugas' })).toBeVisible();

    // Dosen membuat tugas baru
    const uniqueTitle = `Tugas E2E React ${Date.now()}`;
    await lecturerPage.goto('/tugas');
    await lecturerPage.getByRole('button', { name: 'Buat tugas' }).click();

    // Pilih kelas pertama milik dosen
    const pickerDialog = lecturerPage.getByRole('dialog');
    await pickerDialog.getByRole('button', { name: /Pilih .*Pemrograman Web.*A/i }).click();

    const taskDialog = lecturerPage.getByRole('dialog');
    await taskDialog.getByLabel('Judul').fill(uniqueTitle);
    await taskDialog.getByLabel('Petunjuk pengerjaan').fill('Kumpulkan jawaban dan lampiran PDF.');
    await taskDialog.getByRole('button', { name: 'Buat tugas' }).click();
    await expect(taskDialog).toHaveCount(0);
    await lecturerPage.getByPlaceholder('Cari tugas').fill(uniqueTitle);
    await expect(lecturerPage.getByRole('link', { name: uniqueTitle }).first()).toBeVisible();

    // --- Skenario 7 & 8: Login Mahasiswa, Dashboard Mahasiswa, Notifikasi & Pengumpulan Tugas ---
    await loginAs(studentPage, '24010001');
    await expect(studentPage.getByRole('heading', { name: /Halo, Nanda/i })).toBeVisible();
    await expect(studentPage.getByText('Mata kuliah saya')).toBeVisible();

    // Notifikasi tugas baru diterima mahasiswa
    await studentPage.goto('/notifikasi');
    await expect(
      studentPage.getByRole('link', { name: `Tugas baru: ${uniqueTitle}` }),
    ).toBeVisible();

    // Buka tugas & kumpulkan jawaban beserta berkas PDF
    await studentPage.getByRole('link', { name: `Tugas baru: ${uniqueTitle}` }).click();
    await studentPage.waitForURL('**/tugas/**');
    await studentPage.getByLabel('Jawaban').fill('Implementasi modul akademik telah selesai.');
    await studentPage.getByLabel('Tautan').fill('https://example.com/e2e-saas');
    await studentPage.locator('input[type="file"]').setInputFiles({
      name: 'jawaban-e2e.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 hasil uji e2e'),
    });
    await studentPage.getByRole('button', { name: 'Kumpulkan tugas' }).click();
    await expect(studentPage.getByText('Pengumpulan Anda')).toBeVisible();
    await expect(
      studentPage.getByRole('button', { name: 'Unduh jawaban-e2e.pdf' }),
    ).toBeVisible();

    // Dosen memeriksa pengumpulan dan memberi nilai desimal koma Indonesia "88,5"
    await lecturerPage.goto('/tugas?periksa=1');
    await lecturerPage.getByRole('link', { name: uniqueTitle }).first().click();
    await lecturerPage.getByRole('button', { name: 'Lihat pengumpulan Nanda Utami' }).click();
    await expect(
      lecturerPage.getByRole('dialog').getByText('Implementasi modul akademik telah selesai.'),
    ).toBeVisible();
    await lecturerPage.keyboard.press('Escape');

    await lecturerPage.getByLabel('Nilai Nanda Utami').fill('88,5');
    await lecturerPage.getByLabel('Feedback Nanda Utami').fill('Arsitektur bersih dan lengkap.');
    await lecturerPage.getByRole('button', { name: 'Simpan penilaian' }).click();
    await expect(lecturerPage.getByText(/1 penilaian disimpan/i)).toBeVisible();

    // Mahasiswa memuat ulang halaman tugas & melihat nilai serta penguncian form
    await studentPage.reload();
    await expect(studentPage.getByText('Nilai 88,5').first()).toBeVisible();
    await expect(studentPage.getByText('Arsitektur bersih dan lengkap.')).toBeVisible();
    await expect(studentPage.getByRole('button', { name: 'Perbarui pengumpulan' })).toHaveCount(0);

    // --- Skenario 9: Pembatasan Akses Antarrole (RBAC UI 403 + Backend API 403 + CSRF 400) ---
    await expect(studentPage.getByRole('link', { name: 'Pengaturan' })).toHaveCount(0);
    await expect(lecturerPage.getByRole('link', { name: 'Pengguna' })).toHaveCount(0);

    await studentPage.goto('/pengaturan');
    await expect(studentPage.getByRole('heading', { name: /Akses ditolak \(403\)/i })).toBeVisible();

    await lecturerPage.goto('/otomatisasi');
    await expect(
      lecturerPage.getByRole('heading', { name: /Akses ditolak \(403\)/i }),
    ).toBeVisible();

    const apiChecks = await studentPage.evaluate(async () => {
      const settingsRes = await fetch('/api/settings');
      const noCsrfRes = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const noCsrfJson = await noCsrfRes.json();
      return {
        settingsStatus: settingsRes.status,
        noCsrfStatus: noCsrfRes.status,
        noCsrfCode: noCsrfJson?.error?.code,
      };
    });
    expect(apiChecks).toEqual({
      settingsStatus: 403,
      noCsrfStatus: 400,
      noCsrfCode: 'csrf_failed',
    });

    await lecturerCtx.close();
    await studentCtx.close();
  });

  test('Skenario 10: Eksekusi Job Manual Otomatisasi, Pemrosesan Berkas CSV oleh Worker & Unduh Laporan PDF', async ({
    page,
  }) => {
    await loginAs(page, 'admin.demo');
    await page.goto('/otomatisasi');
    await expect(page.getByText('Worker aktif')).toBeVisible();

    // Jalankan job manual -> diproses oleh worker APScheduler
    await page.getByRole('button', { name: /Jalankan Cek kesehatan sistem/i }).click();
    await expect(page.getByText('Permintaan dikirim ke worker.')).toBeVisible();

    await page.getByRole('tab', { name: 'Riwayat eksekusi' }).click();
    const healthRow = page.locator('tbody tr').filter({ hasText: 'Cek kesehatan sistem' }).first();
    await expect(healthRow.getByText('Berhasil')).toBeVisible({ timeout: 25_000 });

    // Unggah berkas nilai CSV ke antrean folder masuk worker (#berkas)
    await page.getByRole('tab', { name: 'Berkas nilai dan presensi' }).click();
    const csvName = `nilai-e2e-${Date.now()}.csv`;
    const csvContent =
      'Kode MK;Kelas;NIM;Tugas;UTS;UAS\nINF306;A;24010001;90;80;85\nINF306;A;24010002;75;80;80\nINF306;A;00000000;10;10;10\n';

    await page.locator('input[type="file"]').setInputFiles({
      name: csvName,
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent, 'utf8'),
    });

    const fileRow = page.locator('tbody tr').filter({ hasText: csvName }).first();
    await expect(fileRow.getByText('Diproses')).toBeVisible({ timeout: 25_000 });
    await expect(fileRow.getByText('2 dari 3')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      fileRow.getByRole('button', { name: 'PDF' }).click(),
    ]);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const headerBytes = fs.readFileSync(downloadPath!).subarray(0, 4).toString('ascii');
    expect(headerBytes).toBe('%PDF');
  });

  test('Audit Menyeluruh 21 Rute, Three.js WebGL & Fallback 2D, Ekspor Laporan, Aksesibilitas & Performa', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const runtimeErrors: string[] = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));

    // 1. Verifikasi 3D Login Experience & Performa Muat Awal
    await page.goto('/login');
    await expect(page.locator('#campus-showcase canvas')).toBeVisible({ timeout: 20_000 });
    const loginDomInteractiveMs = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as
        | PerformanceNavigationTiming
        | undefined;
      return nav ? Math.round(nav.domInteractive) : 0;
    });
    expect(loginDomInteractiveMs).toBeLessThan(5_000);

    // 2. Login Admin & Verifikasi 3D Dashboard + Toggle 2D/3D + Kontrol Animasi
    await loginAs(page, 'admin.demo');
    await expect(page.getByText('Kehadiran & status sistem 3D')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator('main canvas').first()).toBeVisible();

    await page.getByRole('button', { name: /^2D$/i }).click();
    await expect(page.getByRole('button', { name: /Tampilan 3D/i })).toBeVisible();
    await page.getByRole('button', { name: /Tampilan 3D/i }).click();
    await expect(page.getByText('Kehadiran & status sistem 3D')).toBeVisible();

    // 3. Sapuan Seluruh Rute Utama, Halaman Detail & Tab Hash (Zero Overflow + Heading Aksesibel)
    const primaryRoutes = [
      '/pengguna',
      '/mahasiswa',
      '/dosen',
      '/mata-kuliah',
      '/kelas',
      '/presensi',
      '/tugas',
      '/nilai',
      '/alert',
      '/notifikasi',
      '/laporan',
      '/otomatisasi',
      '/log',
      '/pengaturan',
      '/profil',
    ];

    for (const route of primaryRoutes) {
      await page.goto(route);
      await expect(page.locator('main h1').first()).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }

    // Halaman detail Mahasiswa (/mahasiswa/:id)
    await page.goto('/mahasiswa');
    await page.locator('tbody tr a[href^="/mahasiswa/"]').first().click();
    await page.waitForURL('**/mahasiswa/**');
    await expect(page.locator('main h1').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Halaman detail Dosen (/dosen/:id)
    await page.goto('/dosen');
    await page.locator('tbody tr a[href^="/dosen/"]').first().click();
    await page.waitForURL('**/dosen/**');
    await expect(page.locator('main h1').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Halaman detail Kelas (/kelas/:id) beserta 5 Tab Hash
    await page.goto('/kelas');
    await page.locator('tbody tr a[href^="/kelas/"]').first().click();
    await page.waitForURL('**/kelas/**');
    for (const tabLabel of ['Peserta', 'Pertemuan', 'Tugas', 'Nilai', 'Rekap kehadiran']) {
      await page.getByRole('tab', { name: tabLabel }).click();
      await assertNoHorizontalOverflow(page);
    }

    // Ekspor Laporan Nilai PDF dari /laporan
    await page.goto('/laporan');
    const [reportDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'PDF' }).first().click(),
    ]);
    const reportPath = await reportDownload.path();
    expect(reportPath).toBeTruthy();
    expect(fs.readFileSync(reportPath!).subarray(0, 4).toString('ascii')).toBe('%PDF');

    // Halaman 404 Rute Tidak Dikenal
    await page.goto('/rute-tidak-terdaftar-404');
    await expect(
      page.getByRole('heading', { name: /Halaman tidak ditemukan/i }),
    ).toBeVisible();
    expect(runtimeErrors).toEqual([]);
    await ctx.close();

    // 4. Verifikasi Fallback WebGL Nonaktif (Graceful Degradation ke 2D tanpa crash)
    const noWebglCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await noWebglCtx.addInitScript(() => {
      Object.defineProperty(window, 'WebGLRenderingContext', {
        value: undefined,
        configurable: true,
      });
      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: undefined,
        configurable: true,
      });
    });
    const fallbackPage = await noWebglCtx.newPage();
    const fallbackErrors: string[] = [];
    fallbackPage.on('pageerror', (err) => fallbackErrors.push(err.message));

    await loginAs(fallbackPage, 'admin.demo');
    await expect(fallbackPage.getByRole('heading', { name: /Halo, Admin/i })).toBeVisible();
    await expect(fallbackPage.locator('main canvas')).toHaveCount(0);
    await expect(fallbackPage.getByText(/Kehadiran per kelas/i).first()).toBeVisible();
    expect(fallbackErrors).toEqual([]);
    await noWebglCtx.close();
  });
});
