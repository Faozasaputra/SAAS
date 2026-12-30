import { RoundedBox, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  MeshPhysicalMaterial,
  type Group,
  type Mesh,
  type Object3D,
} from 'three';
import { disposeObject3D } from '../utils/disposeThree';

export const SAAS_EMBLEM_GLB_URL = '/models/saas-emblem.glb';

interface TierVisualSpec {
  color: string;
  emissive: string;
  edge: string;
  baseY: number;
}

const TIER_SPECS: Record<string, TierVisualSpec> = {
  TierFoundation: {
    color: '#059669',
    emissive: '#047857',
    edge: '#6ee7b7',
    baseY: -0.34,
  },
  TierAcademic: {
    color: '#10b981',
    emissive: '#0d9488',
    edge: '#a7f3d0',
    baseY: 0,
  },
  TierExcellence: {
    color: '#6ee7b7',
    emissive: '#34d399',
    edge: '#ecfdf5',
    baseY: 0.34,
  },
};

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

function ProceduralEmblemFallback({ spread }: { spread: number }) {
  return (
    <group>
      <RoundedBox
        args={[1.14, 0.16, 1.14]}
        radius={0.045}
        smoothness={4}
        position={[0, -0.34 * spread, 0]}
        rotation={[0, Math.PI / 4, 0]}
      >
        <meshPhysicalMaterial
          color="#059669"
          emissive="#047857"
          emissiveIntensity={0.28}
          roughness={0.08}
          metalness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.06}
          iridescence={0.48}
          transparent
          opacity={0.84}
        />
      </RoundedBox>

      <RoundedBox
        args={[0.94, 0.16, 0.94]}
        radius={0.045}
        smoothness={4}
        position={[0, 0, 0]}
        rotation={[0, Math.PI / 4, 0]}
      >
        <meshPhysicalMaterial
          color="#10b981"
          emissive="#0d9488"
          emissiveIntensity={0.32}
          roughness={0.06}
          metalness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.05}
          iridescence={0.56}
          transparent
          opacity={0.82}
        />
      </RoundedBox>

      <RoundedBox
        args={[0.74, 0.16, 0.74]}
        radius={0.045}
        smoothness={4}
        position={[0, 0.34 * spread, 0]}
        rotation={[0, Math.PI / 4, 0]}
      >
        <meshPhysicalMaterial
          color="#6ee7b7"
          emissive="#34d399"
          emissiveIntensity={0.38}
          roughness={0.05}
          metalness={0.1}
          clearcoat={1}
          clearcoatRoughness={0.04}
          iridescence={0.65}
          transparent
          opacity={0.88}
        />
      </RoundedBox>
    </group>
  );
}

function LoadedGlbEmblem({ hovered, pulse }: { hovered: boolean; pulse: number }) {
  const gltf = useGLTF(SAAS_EMBLEM_GLB_URL);
  const tierNodesRef = useRef<Array<{ node: Object3D; baseY: number; mat: MeshPhysicalMaterial }>>(
    [],
  );

  const cloned = useMemo(() => {
    const copy = gltf.scene.clone(true);
    const tiers: Array<{ node: Object3D; baseY: number; mat: MeshPhysicalMaterial }> = [];
    const meshes: Mesh[] = [];

    copy.traverse((node) => {
      if ('isMesh' in node && (node as Mesh).isMesh) {
        meshes.push(node as Mesh);
      }
    });

    meshes.forEach((mesh, index) => {
      const fallbackKeys = ['TierFoundation', 'TierAcademic', 'TierExcellence'] as const;
      const spec =
        TIER_SPECS[mesh.name] ?? TIER_SPECS[fallbackKeys[index % fallbackKeys.length]!]!;

      mesh.geometry = mesh.geometry.clone();
      const glassMat = new MeshPhysicalMaterial({
        color: spec.color,
        emissive: spec.emissive,
        emissiveIntensity: 0.28,
        roughness: 0.07,
        metalness: 0.08,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        iridescence: 0.55,
        iridescenceIOR: 1.35,
        ior: 1.46,
        transparent: true,
        opacity: 0.84,
      });
      mesh.material = glassMat;

      // Tambahkan garis tepi kaca specular berkilau pada setiap tingkat lambang
      const edgeGeom = new EdgesGeometry(mesh.geometry);
      const edgeMat = new LineBasicMaterial({
        color: spec.edge,
        transparent: true,
        opacity: 0.88,
      });
      const rim = new LineSegments(edgeGeom, edgeMat);
      mesh.add(rim);

      tiers.push({
        node: mesh,
        baseY: mesh.position.y || spec.baseY,
        mat: glassMat,
      });
    });

    tierNodesRef.current = tiers;
    return copy;
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposeObject3D(cloned);
    };
  }, [cloned]);

  useFrame((_, delta) => {
    const spreadTarget = hovered ? 1.34 : 1 + pulse * 0.28;
    const ease = 1 - Math.exp(-Math.min(delta, 0.05) * 9);
    tierNodesRef.current.forEach((item, idx) => {
      const targetY = item.baseY * spreadTarget;
      item.node.position.y += (targetY - item.node.position.y) * ease;
      item.node.rotation.y = (hovered ? 0.16 : 0) * (idx - 1);
      item.mat.emissiveIntensity = (hovered ? 0.48 : 0.26) + pulse * 0.45;
    });
  });

  return <primitive object={cloned} />;
}

export interface SaasEmblemModelProps {
  position?: [number, number, number];
  scale?: number;
  playing?: boolean;
  onPulse?: () => void;
}

/**
 * Model 3D Kristal Glassmorphism Akademik SAAS (/models/saas-emblem.glb):
 * - Material kaca fisik berlapis clearcoat + iridescence + specular edge rim
 * - Responsif terhadap hover (ekspansi lapisan hologram), pergerakan kursor, dan klik (putaran energi 360°).
 */
export function SaasEmblemModel({
  position = [0, 0, 0],
  scale = 1,
  playing = true,
  onPulse,
}: SaasEmblemModelProps) {
  const groupRef = useRef<Group | null>(null);
  const crownRef = useRef<Mesh | null>(null);
  const haloRef = useRef<Mesh | null>(null);
  const spinBoostRef = useRef(0);
  const pulseValueRef = useRef(0);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = '';
      }
    };
  }, []);

  useFrame((state, delta) => {
    const node = groupRef.current;
    if (!node) return;
    const dt = Math.min(delta, 0.05);

    spinBoostRef.current = Math.max(0, spinBoostRef.current - dt * 2.8);
    pulseValueRef.current = Math.max(0, pulseValueRef.current - dt * 1.9);

    if (playing || spinBoostRef.current > 0.01) {
      node.rotation.y += dt * ((hovered ? 0.95 : 0.42) + spinBoostRef.current * 4.2);
      node.position.y =
        position[1] + Math.sin(state.clock.elapsedTime * 1.35) * 0.075;
    }

    // Kemiringan halus mengikuti posisi pointer pengguna
    const pointerTiltX = 0.24 - state.pointer.y * 0.16;
    const pointerTiltZ = -state.pointer.x * 0.14;
    const ease = 1 - Math.exp(-dt * 7);
    node.rotation.x += (pointerTiltX - node.rotation.x) * ease;
    node.rotation.z += (pointerTiltZ - node.rotation.z) * ease;

    const targetScale = scale * (hovered ? 1.1 : 1) * (1 + pulseValueRef.current * 0.08);
    node.scale.setScalar(node.scale.x + (targetScale - node.scale.x) * ease);

    if (crownRef.current) {
      crownRef.current.rotation.y -= dt * 1.5;
      crownRef.current.position.y =
        0.68 + (hovered ? 0.14 : 0) + Math.sin(state.clock.elapsedTime * 2.4) * 0.04;
    }

    if (haloRef.current) {
      const haloScale = 1 + pulseValueRef.current * 0.65;
      haloRef.current.scale.setScalar(haloScale);
    }
  });

  const handleClick = () => {
    spinBoostRef.current = 1.15;
    pulseValueRef.current = 1;
    onPulse?.();
  };

  return (
    <group
      ref={groupRef}
      position={position}
      scale={scale}
      rotation={[0.24, -0.45, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = '';
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        handleClick();
      }}
    >
      {/* Permata Puncak Akademik (Hologram Core) */}
      <mesh ref={crownRef} position={[0, 0.68, 0]}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshPhysicalMaterial
          color="#fde68a"
          emissive="#f59e0b"
          emissiveIntensity={hovered ? 0.85 : 0.45}
          roughness={0.05}
          clearcoat={1}
          iridescence={0.6}
        />
      </mesh>

      {/* Cincin Halo Kaca Dasar */}
      <mesh ref={haloRef} position={[0, -0.56, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.72, 0.015, 16, 72]} />
        <meshPhysicalMaterial
          color="#a7f3d0"
          emissive="#34d399"
          emissiveIntensity={hovered ? 0.7 : 0.32}
          transparent
          opacity={0.75}
          roughness={0.1}
          clearcoat={1}
        />
      </mesh>

      <ModelLoadErrorBoundary fallback={<ProceduralEmblemFallback spread={hovered ? 1.3 : 1} />}>
        <Suspense fallback={<ProceduralEmblemFallback spread={hovered ? 1.3 : 1} />}>
          <LoadedGlbEmblem hovered={hovered} pulse={pulseValueRef.current} />
        </Suspense>
      </ModelLoadErrorBoundary>
    </group>
  );
}
