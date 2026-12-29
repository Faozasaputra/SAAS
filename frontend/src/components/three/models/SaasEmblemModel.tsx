import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Group, Mesh } from 'three';
import { disposeObject3D } from '../utils/disposeThree';

export const SAAS_EMBLEM_GLB_URL = '/models/saas-emblem.glb';

class ModelLoadErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function ProceduralEmblemFallback() {
  return (
    <group>
      <mesh position={[0, -0.34, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[1.15, 0.14, 1.15]} />
        <meshStandardMaterial color="#0b6b4f" roughness={0.25} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.96, 0.14, 0.96]} />
        <meshStandardMaterial color="#3d9f7b" roughness={0.2} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.34, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.78, 0.14, 0.78]} />
        <meshStandardMaterial color="#a9dcc6" roughness={0.16} metalness={0.28} />
      </mesh>
    </group>
  );
}

function LoadedGlbEmblem() {
  const gltf = useGLTF(SAAS_EMBLEM_GLB_URL);
  const cloned = useMemo(() => {
    const copy = gltf.scene.clone(true);
    copy.traverse((node) => {
      if ('isMesh' in node && (node as Mesh).isMesh) {
        const mesh = node as Mesh;
        mesh.geometry = mesh.geometry.clone();
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
      }
    });
    return copy;
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposeObject3D(cloned);
    };
  }, [cloned]);

  return <primitive object={cloned} />;
}

export interface SaasEmblemModelProps {
  position?: [number, number, number];
  scale?: number;
  playing?: boolean;
}

/**
 * Model 3D GLB lambang berlapis akademik SAAS (/models/saas-emblem.glb)
 * dengan interaksi hover halus dan fallback prosedural apabila berkas GLB tertahan jaringan.
 */
export function SaasEmblemModel({
  position = [0, 0, 0],
  scale = 1,
  playing = true,
}: SaasEmblemModelProps) {
  const groupRef = useRef<Group | null>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state, delta) => {
    const node = groupRef.current;
    if (!node) return;
    if (playing) {
      node.rotation.y += delta * (hovered ? 0.85 : 0.35);
      node.position.y = position[1] + Math.sin(state.clock.elapsedTime * 1.3) * 0.08;
    }
    const targetScale = hovered ? scale * 1.08 : scale;
    const ease = 1 - Math.exp(-delta * 8);
    node.scale.setScalar(node.scale.x + (targetScale - node.scale.x) * ease);
  });

  return (
    <group
      ref={groupRef}
      position={position}
      scale={scale}
      rotation={[0.22, -0.45, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <ModelLoadErrorBoundary fallback={<ProceduralEmblemFallback />}>
        <Suspense fallback={<ProceduralEmblemFallback />}>
          <LoadedGlbEmblem />
        </Suspense>
      </ModelLoadErrorBoundary>
    </group>
  );
}
