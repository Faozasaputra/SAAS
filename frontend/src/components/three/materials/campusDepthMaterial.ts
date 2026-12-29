import { ShaderMaterial, Texture, Vector2 } from 'three';

const CAMPUS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CAMPUS_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uPhoto;
  uniform sampler2D uDepth;
  uniform vec2 uScale;
  uniform vec2 uOrigin;
  uniform vec2 uShift;
  uniform float uVignette;

  void main() {
    vec2 uv = uOrigin + vUv * uScale;
    vec2 moved = uv;
    for (int i = 0; i < 4; i++) {
      float d = texture2D(uDepth, clamp(moved, 0.001, 0.999)).r;
      moved = uv - uShift * (d - 0.28);
    }
    vec4 color = texture2D(uPhoto, clamp(moved, 0.001, 0.999));
    float dist = distance(vUv, vec2(0.5, 0.52));
    float vig = smoothstep(0.95, 0.25, dist * uVignette);
    gl_FragColor = vec4(color.rgb * mix(0.84, 1.0, vig), 1.0);
  }
`;

export interface CampusDepthUniforms {
  [uniform: string]: { value: unknown };
  uPhoto: { value: Texture | null };
  uDepth: { value: Texture | null };
  uScale: { value: Vector2 };
  uOrigin: { value: Vector2 };
  uShift: { value: Vector2 };
  uVignette: { value: number };
}

/**
 * Membangun ShaderMaterial efek paralaks peta kedalaman (depth-map parallax)
 * yang ditingkatkan dari scenes/campus.js agar berjalan deklaratif di dalam R3F.
 */
export function createCampusDepthMaterial(): ShaderMaterial {
  const uniforms: CampusDepthUniforms = {
    uPhoto: { value: null },
    uDepth: { value: null },
    uScale: { value: new Vector2(0.955, 0.955) },
    uOrigin: { value: new Vector2(0.0216, 0.0171) },
    uShift: { value: new Vector2(0, 0) },
    uVignette: { value: 0.65 },
  };

  return new ShaderMaterial({
    uniforms,
    vertexShader: CAMPUS_VERTEX_SHADER,
    fragmentShader: CAMPUS_FRAGMENT_SHADER,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
}

const FOCUS_POINT: readonly [number, number] = [0.48, 0.62];
const COVER_ZOOM = 0.955;

export function updateCoverUniforms(
  material: ShaderMaterial,
  viewportWidth: number,
  viewportHeight: number,
): void {
  if (!viewportWidth || !viewportHeight) return;
  const aspect = viewportWidth / viewportHeight;
  const spanX = Math.min(1, aspect) * COVER_ZOOM;
  const spanY = Math.min(1, 1 / aspect) * COVER_ZOOM;
  (material.uniforms.uScale?.value as Vector2 | undefined)?.set(spanX, spanY);
  (material.uniforms.uOrigin?.value as Vector2 | undefined)?.set(
    (1 - spanX) * FOCUS_POINT[0],
    (1 - spanY) * (1 - FOCUS_POINT[1]),
  );
}
