import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  ClampToEdgeWrapping,
  LinearFilter,
  PerspectiveCamera,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
} from 'three';
import {
  createCampusDepthMaterial,
  updateCoverUniforms,
} from '../materials/campusDepthMaterial';

export interface CampusParallaxBackdropProps {
  isDark: boolean;
  playing: boolean;
}

/**
 * Bidang latar paralaks gedung kampus 3D dengan peta kedalaman (campus-depth.webp)
 * yang merespons pergerakan pointer secara halus dan berganti tekstur siang/malam.
 */
export function CampusParallaxBackdrop({ isDark, playing }: CampusParallaxBackdropProps) {
  const { size, camera, invalidate } = useThree();
  const material = useMemo(() => createCampusDepthMaterial(), []);
  const pointerTarget = useRef<[number, number]>([0, 0]);
  const pointerCurrent = useRef<[number, number]>([0, 0]);
  const loadedTexturesRef = useRef<{ photo: Texture | null; depth: Texture | null }>({
    photo: null,
    depth: null,
  });

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      if (!window.innerWidth || !window.innerHeight) return;
      pointerTarget.current = [
        (event.clientX / window.innerWidth - 0.5) * 2,
        (event.clientY / window.innerHeight - 0.5) * 2,
      ];
      invalidate();
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [invalidate]);

  useEffect(() => {
    let cancelled = false;
    const loader = new TextureLoader();
    const photoUrl = isDark ? '/images/campus-night.webp' : '/images/campus-day.webp';

    loader.load(
      photoUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.wrapS = ClampToEdgeWrapping;
        tex.wrapT = ClampToEdgeWrapping;
        tex.minFilter = LinearFilter;
        tex.colorSpace = SRGBColorSpace;
        loadedTexturesRef.current.photo?.dispose();
        loadedTexturesRef.current.photo = tex;
        material.uniforms.uPhoto!.value = tex;
        material.needsUpdate = true;
        invalidate();
      },
      undefined,
      () => {},
    );

    if (!loadedTexturesRef.current.depth) {
      loader.load(
        '/images/campus-depth.webp',
        (depthTex) => {
          if (cancelled) {
            depthTex.dispose();
            return;
          }
          depthTex.wrapS = ClampToEdgeWrapping;
          depthTex.wrapT = ClampToEdgeWrapping;
          depthTex.minFilter = LinearFilter;
          loadedTexturesRef.current.depth = depthTex;
          material.uniforms.uDepth!.value = depthTex;
          material.needsUpdate = true;
          invalidate();
        },
        undefined,
        () => {},
      );
    }

    return () => {
      cancelled = true;
    };
  }, [isDark, material, invalidate]);

  useEffect(() => {
    updateCoverUniforms(material, size.width, size.height);
    invalidate();
  }, [material, size.width, size.height, invalidate]);

  useEffect(() => {
    return () => {
      loadedTexturesRef.current.photo?.dispose();
      loadedTexturesRef.current.depth?.dispose();
      material.dispose();
    };
  }, [material]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const idleX = playing ? Math.sin(t / 2.6) * 0.42 : 0;
    const idleY = playing ? Math.cos(t / 3.4) * 0.2 : 0;
    const goalX = pointerTarget.current[0] + idleX;
    const goalY = pointerTarget.current[1] + idleY;

    pointerCurrent.current[0] += (goalX - pointerCurrent.current[0]) * 0.07;
    pointerCurrent.current[1] += (goalY - pointerCurrent.current[1]) * 0.07;

    (material.uniforms.uShift?.value as Vector2 | undefined)?.set(
      pointerCurrent.current[0] * 0.028,
      pointerCurrent.current[1] * 0.014,
    );
  });

  // Hitung ukuran bidang di z = -3.2 dengan margin aman (1.6x) agar tidak pernah terpotong
  // saat kamera dirotasi/digeser maupun pada rasio layar ultra-lebar.
  const depthZ = -3.2;
  const dist = Math.abs(camera.position.z - depthZ);
  const fovRad =
    camera instanceof PerspectiveCamera ? (camera.fov * Math.PI) / 180 : (32 * Math.PI) / 180;
  const planeHeight = 2 * Math.tan(fovRad / 2) * dist * 1.65;
  const aspect = size.height > 0 ? size.width / size.height : 1.5;
  const planeWidth = planeHeight * aspect;

  if (!loadedTexturesRef.current.photo || !loadedTexturesRef.current.depth) {
    return null;
  }

  return (
    <mesh position={[0, 0, depthZ]} renderOrder={-10} material={material}>
      <planeGeometry args={[planeWidth, planeHeight]} />
    </mesh>
  );
}
