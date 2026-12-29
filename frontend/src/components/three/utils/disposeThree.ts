import type { Material, Object3D, Texture } from 'three';

function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value && typeof value === 'object' && 'isTexture' in value) {
      (value as Texture).dispose();
    }
  }
  material.dispose();
}

/**
 * Membersihkan seluruh BufferGeometry, Material, dan Texture pada subtree Object3D
 * saat komponen di-unmount untuk mencegah kebocoran memori GPU di aplikasi SPA.
 */
export function disposeObject3D(root: Object3D | null | undefined): void {
  if (!root) return;
  root.traverse((obj) => {
    const maybeMesh = obj as Object3D & {
      geometry?: { dispose?: () => void };
      material?: Material | Material[];
    };
    maybeMesh.geometry?.dispose?.();
    if (Array.isArray(maybeMesh.material)) {
      maybeMesh.material.forEach(disposeMaterial);
    } else if (maybeMesh.material) {
      disposeMaterial(maybeMesh.material);
    }
  });
}
