import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BAR_MAX_HEIGHT,
  computeAttendanceBars3D,
  computeSystemBeaconMetrics,
  computeThresholdHeight3D,
  disposeObject3D,
  resetWebGLSupportCacheForTest,
  ThreeCanvasShell,
} from '@/components/three';
import { LoginVisualShowcase } from '@/features/authentication/LoginVisualShowcase';
import type { DashboardClassAttendance } from '@/types/domain';

describe('SAAS Phase 8: Three.js, React Three Fiber, GLB Asset & WebGL Fallback', () => {
  afterEach(() => {
    resetWebGLSupportCacheForTest(null);
  });

  it('memuat dan memvalidasi aset model 3D biner GLB (/public/models/saas-emblem.glb) dengan GLTFLoader', async () => {
    const glbPath = path.resolve(process.cwd(), 'public/models/saas-emblem.glb');
    expect(fs.existsSync(glbPath)).toBe(true);

    const raw = fs.readFileSync(glbPath);
    // Header magic "glTF" (0x46546c67) & version 2
    expect(raw.readUInt32LE(0)).toBe(0x46546c67);
    expect(raw.readUInt32LE(4)).toBe(2);

    const vmBytes = new Uint8Array(raw.byteLength);
    vmBytes.set(raw);
    const loader = new GLTFLoader();
    const parsed = await new Promise<{ scene: Group }>((resolve, reject) => {
      loader.parse(vmBytes.buffer, '', (gltf) => resolve(gltf as { scene: Group }), reject);
    });

    const root = parsed.scene.getObjectByName('SaasAcademicEmblemRoot');
    expect(root).toBeDefined();
    expect(root?.children).toHaveLength(3);
    expect(parsed.scene.getObjectByName('TierFoundation')).toBeDefined();
    expect(parsed.scene.getObjectByName('TierAcademic')).toBeDefined();
    expect(parsed.scene.getObjectByName('TierExcellence')).toBeDefined();
  });

  it('memetakan data kehadiran aktual dan status worker/alert ke koordinat 3D tanpa mengarang data palsu', () => {
    const classes: DashboardClassAttendance[] = [
      {
        id: 1,
        label: 'IF101 Algoritma - A',
        short: 'IF101-A',
        risk: 0,
        held: 10,
        present: 10,
        percent: 100,
        zone: 'aman',
      },
      {
        id: 2,
        label: 'IF102 Kalkulus - B',
        short: 'IF102-B',
        risk: 0,
        held: 0,
        present: 0,
        percent: null, // Kelas belum ada pertemuan wajib disaring keluar, tidak boleh dipalsukan jadi 0%
        zone: null,
      },
      {
        id: 3,
        label: 'IF103 Jaringan - A',
        short: 'IF103-A',
        risk: 4,
        held: 10,
        present: 6,
        percent: 60,
        zone: 'kurang',
      },
    ];

    const result = computeAttendanceBars3D(classes);
    expect(result.measuredCount).toBe(2);
    expect(result.bars).toHaveLength(2);
    expect(result.bars[0]?.targetHeight).toBeCloseTo(BAR_MAX_HEIGHT, 4);
    expect(result.bars[1]?.targetHeight).toBeCloseTo(0.6 * BAR_MAX_HEIGHT, 4);
    expect(result.bars[1]?.palette.glassColor).toBe('#e06a5c');
    expect(computeThresholdHeight3D(75)).toBeCloseTo(0.75 * BAR_MAX_HEIGHT, 4);

    // Uji paginasi bila jumlah kelas terukur > 12
    const manyClasses: DashboardClassAttendance[] = Array.from({ length: 15 }, (_, idx) => ({
      id: idx + 1,
      label: `Kelas ${idx + 1}`,
      short: `K-${idx + 1}`,
      risk: 0,
      held: 5,
      present: 4,
      percent: 80,
      zone: 'aman',
    }));
    const page1 = computeAttendanceBars3D(manyClasses, 0);
    const page2 = computeAttendanceBars3D(manyClasses, 1);
    expect(page1.totalPages).toBe(2);
    expect(page1.bars).toHaveLength(12);
    expect(page2.bars).toHaveLength(3);

    // Uji pemetaan suar pemantauan worker & alert nyata
    const beacon = computeSystemBeaconMetrics(
      {
        worker: { online: true, host: 'NODE-1', started_at: null, last_beat_at: null },
        today: { success: 8, failed: 1 },
        jobs: [],
      },
      {
        counts: { critical: 2, warning: 3, information: 4 },
        latest: [],
      },
    );
    expect(beacon.workerOnline).toBe(true);
    expect(beacon.beaconColor).toBe('#ef4444');
    expect(beacon.orbitNodeCount).toBe(5);
    expect(beacon.totalOpenAlerts).toBe(9);
  });

  it('membersihkan seluruh geometri, material, dan tekstur GPU melalui disposeObject3D', () => {
    const geom = new BoxGeometry(1, 1, 1);
    const tex = new Texture();
    const mat = new MeshStandardMaterial({ map: tex });
    const mesh = new Mesh(geom, mat);
    const group = new Group();
    group.add(mesh);

    const geomSpy = vi.spyOn(geom, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');
    const texSpy = vi.spyOn(tex, 'dispose');

    disposeObject3D(group);

    expect(geomSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(texSpy).toHaveBeenCalledTimes(1);
  });

  it('menampilkan fallback 2D secara otomatis ketika WebGL tidak tersedia di perangkat pengguna', () => {
    resetWebGLSupportCacheForTest(false);

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ThreeCanvasShell fallback={<div data-testid="fallback-2d">Mode 2D Aktif</div>}>
          <div>Konten WebGL</div>
        </ThreeCanvasShell>
        <LoginVisualShowcase />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('fallback-2d')).toHaveTextContent('Mode 2D Aktif');
    expect(
      screen.getByAltText(/Gedung universitas beratap joglo/i),
    ).toBeInTheDocument();
  });
});
