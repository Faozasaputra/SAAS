import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from '@/components/layout';
import { DataTable, paginateLocalRows, type DataTableColumn } from '@/components/tables';
import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  ErrorState,
  Input,
  PassStatusBadge,
  PresenceMeter,
  SegmentedControl,
  Select,
  StatusBadge,
  Switch,
  Tabs,
  ToastViewport,
} from '@/components/ui';
import { AppLayout } from '@/layouts';
import { useToastStore } from '@/stores/toastStore';
import type { CurrentUser } from '@/types/domain';

const mockAdminUser: CurrentUser = {
  id: 1,
  username: 'admin.demo',
  full_name: 'Admin Contoh',
  email: 'admin@example.com',
  role: 'admin',
  is_enabled: true,
  must_change_password: false,
  photo: null,
  last_login_at: '2026-12-27T08:00:00',
  permissions: [
    'dashboard.read',
    'alerts.read',
    'students.list',
    'lecturers.write',
    'courses.read',
    'classes.read',
    'assignments.read',
    'grades.read',
    'attendance.read',
    'reports.read',
    'automation.manage',
    'notifications.read',
    'users.manage',
    'logs.read',
    'settings.manage',
  ],
  preferences: { theme: 'terang', motion: 'aktif', sound: true, browser: true },
  identity: null,
};

describe('SAAS Design System & App Shell Components', () => {
  it('menangani state loading Button, toggle kata sandi Input, error aksesibel, Select, Switch, dan SegmentedControl', async () => {
    const user = userEvent.setup();
    const onSwitch = vi.fn();
    const onSegment = vi.fn();

    render(
      <div>
        <Button variant="brand" isLoading>
          Menyimpan
        </Button>
        <Input
          label="Kata sandi"
          type="password"
          enablePasswordToggle
          defaultValue="Rahasia123"
          error="Minimal 10 karakter."
        />
        <Select
          label="Status mahasiswa"
          value="aktif"
          onChange={() => {}}
          options={[
            { value: 'aktif', label: 'Aktif' },
            { value: 'cuti', label: 'Cuti' },
          ]}
        />
        <Switch label="Suara peringatan" checked={false} onChange={onSwitch} />
        <SegmentedControl
          name="presensi-1"
          ariaLabel="Presensi Mahasiswa 1"
          value="hadir"
          onChange={onSegment}
          options={[
            { value: 'hadir', label: 'Hadir', tone: 'brand' },
            { value: 'izin', label: 'Izin', tone: 'warning' },
            { value: 'alpa', label: 'Alpa', tone: 'danger' },
          ]}
        />
      </div>,
    );

    const loadingBtn = screen.getByRole('button', { name: 'Menyimpan' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');

    const pwdInput = screen.getByLabelText('Kata sandi');
    expect(pwdInput).toHaveAttribute('type', 'password');
    expect(pwdInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Minimal 10 karakter.');

    await user.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
    expect(pwdInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('switch', { name: 'Suara peringatan' }));
    expect(onSwitch).toHaveBeenCalledWith(true);

    await user.click(screen.getByText('Alpa'));
    expect(onSegment).toHaveBeenCalledWith('alpa');
  });

  it('merender StatusBadge, PassStatusBadge, PresenceMeter aksesibel, ErrorState retry, dan Toast', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    useToastStore.getState().clearToasts();

    render(
      <div>
        <StatusBadge status="berlangsung" />
        <PassStatusBadge isPassed={null} />
        <PassStatusBadge isPassed={true} />
        <PresenceMeter percent={68.4} zone="kurang" threshold={75} />
        <ErrorState message="Koneksi terputus" onRetry={onRetry} />
        <ToastViewport />
      </div>,
    );

    expect(screen.getByText('Sudah berlangsung')).toBeInTheDocument();
    expect(screen.getByText('Belum lengkap')).toBeInTheDocument();
    expect(screen.getByText('Lulus')).toBeInTheDocument();
    expect(screen.getByText(/68,4%/)).toBeInTheDocument();
    expect(screen.getByText(/Di bawah batas/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Coba lagi/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    act(() => {
      useToastStore.getState().pushToast({
        title: 'Data berhasil disimpan',
        variant: 'success',
        durationMs: 0,
      });
    });
    expect(await screen.findByText('Data berhasil disimpan')).toBeInTheDocument();
    act(() => {
      useToastStore.getState().clearToasts();
    });
  });

  it('mendukung Modal konfirmasi (Escape & klik tombol), DropdownMenu, dan Tabs tersinkron hash URL', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onMenuSelect = vi.fn();

    function InteractiveHarness() {
      const [open, setOpen] = useState(true);
      return (
        <MemoryRouter
          initialEntries={['/kelas/1#nilai']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <ConfirmDialog
            open={open}
            onClose={() => setOpen(false)}
            onConfirm={onConfirm}
            title="Hapus mahasiswa"
            message="Data akan dihapus permanen."
            confirmLabel="Ya, hapus"
          />
          <DropdownMenu
            trigger={({ toggle }) => <Button onClick={toggle}>Aksi baris</Button>}
            items={[{ key: 'edit', label: 'Ubah data', onSelect: onMenuSelect }]}
          />
          <Tabs
            syncHash
            items={[
              { key: 'peserta', label: 'Peserta', tally: 21, content: <p>Isi tab peserta</p> },
              { key: 'nilai', label: 'Nilai', content: <p>Isi tab nilai aktif</p> },
            ]}
          />
        </MemoryRouter>
      );
    }

    render(<InteractiveHarness />);

    expect(screen.getByRole('dialog', { name: 'Hapus mahasiswa' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ya, hapus' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Tab awal mengikuti hash #nilai dari URL
    expect(screen.getByText('Isi tab nilai aktif')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Peserta/i }));
    expect(screen.getByText('Isi tab peserta')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aksi baris' }));
    await user.click(screen.getByRole('menuitem', { name: 'Ubah data' }));
    expect(onMenuSelect).toHaveBeenCalledTimes(1);
  });

  it('merender DataTable dengan sorting, filter pencarian, dan paginasi', async () => {
    const user = userEvent.setup();
    interface Row {
      id: number;
      nim: string;
      name: string;
    }

    const allRows: Row[] = [
      { id: 1, nim: '24010001', name: 'Adi Pratama' },
      { id: 2, nim: '24010002', name: 'Citra Lestari' },
      { id: 3, nim: '24010003', name: 'Dewi Rahayu' },
    ];

    const columns: DataTableColumn<Row>[] = [
      { id: 'name', header: 'Nama', sortKey: 'name', isLead: true, cell: (r) => r.name },
      { id: 'nim', header: 'NIM', numeric: true, cell: (r) => r.nim },
    ];

    function TableHarness() {
      const [page, setPage] = useState(1);
      const [query, setQuery] = useState('');
      const [sort, setSort] = useState('name');
      const { rows, meta } = paginateLocalRows(allRows, {
        page,
        perPage: 2,
        query,
        matchQuery: (row, q) => row.name.toLowerCase().includes(q) || row.nim.includes(q),
      });

      return (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => String(r.id)}
          meta={meta}
          onPageChange={setPage}
          searchValue={query}
          onSearchChange={(val) => {
            setQuery(val);
            setPage(1);
          }}
          searchPlaceholder="Cari mahasiswa"
          sort={sort}
          onSortChange={setSort}
        />
      );
    }

    render(<TableHarness />);

    expect(screen.getByText('1 sampai 2 dari 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Berikutnya/i }));
    expect(screen.getByText('3 sampai 3 dari 3')).toBeInTheDocument();

    const sortBtn = screen.getByRole('button', { name: 'Nama' });
    expect(sortBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(sortBtn);

    await user.type(screen.getByPlaceholderText('Cari mahasiswa'), 'TidakAda999');
    expect(screen.getByText('Tidak ada yang cocok')).toBeInTheDocument();
  });

  it('merender AppLayout lengkap dengan Sidebar role-based, collapse toggle, ThemeToggle, dan menu akun', async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <MemoryRouter
        initialEntries={['/mahasiswa']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AppLayout user={mockAdminUser} institutionName="Kampus Contoh" onLogout={onLogout}>
          <PageHeader title="Mahasiswa" description="Daftar mahasiswa aktif." />
        </AppLayout>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Mahasiswa' })).toBeInTheDocument();
    expect(screen.getByText('Kampus Contoh')).toBeInTheDocument();

    // Ciutkan sidebar desktop
    await user.click(screen.getByRole('button', { name: 'Ciutkan sidebar' }));
    expect(screen.getByRole('button', { name: 'Perluas sidebar' })).toBeInTheDocument();

    // Menu akun & aksi Keluar
    await user.click(screen.getByRole('button', { name: /Menu akun Admin Contoh/i }));
    await user.click(screen.getByRole('menuitem', { name: /Keluar/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
