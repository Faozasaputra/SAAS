import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/models');
const outFile = path.join(outDir, 'saas-emblem.glb');

/**
 * Membangun geometri prisma belah ketupat (diamond slab) bertingkat khas logo 3-lapis SAAS
 * beserta posisi vertex, normal permukaan datar, dan indeks segitiga.
 */
function buildDiamondSlab({ halfWidth, halfDepth, thickness, yCenter }) {
  const yTop = yCenter + thickness / 2;
  const yBot = yCenter - thickness / 2;

  // 4 titik atas & 4 titik bawah (Utara, Timur, Selatan, Barat)
  const top = [
    [0, yTop, -halfDepth],
    [halfWidth, yTop, 0],
    [0, yTop, halfDepth],
    [-halfWidth, yTop, 0],
  ];
  const bot = [
    [0, yBot, -halfDepth],
    [halfWidth, yBot, 0],
    [0, yBot, halfDepth],
    [-halfWidth, yBot, 0],
  ];

  const positions = [];
  const normals = [];
  const indices = [];

  function pushTriangle(a, b, c) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const baseIdx = positions.length / 3;
    for (const pt of [a, b, c]) {
      positions.push(pt[0], pt[1], pt[2]);
      normals.push(nx, ny, nz);
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
  }

  // Permukaan atas (+Y, urutan CCW dilihat dari atas)
  pushTriangle(top[0], top[3], top[1]);
  pushTriangle(top[1], top[3], top[2]);

  // Permukaan bawah (-Y)
  pushTriangle(bot[0], bot[1], bot[3]);
  pushTriangle(bot[1], bot[2], bot[3]);

  // 4 sisi samping
  for (let i = 0; i < 4; i += 1) {
    const next = (i + 1) % 4;
    pushTriangle(top[i], top[next], bot[next]);
    pushTriangle(top[i], bot[next], bot[i]);
  }

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    min[0] = Math.min(min[0], positions[i]);
    min[1] = Math.min(min[1], positions[i + 1]);
    min[2] = Math.min(min[2], positions[i + 2]);
    max[0] = Math.max(max[0], positions[i]);
    max[1] = Math.max(max[1], positions[i + 1]);
    max[2] = Math.max(max[2], positions[i + 2]);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    min,
    max,
  };
}

const tiers = [
  {
    name: 'TierFoundation',
    geom: buildDiamondSlab({ halfWidth: 0.92, halfDepth: 0.62, thickness: 0.14, yCenter: -0.34 }),
    color: [0.043, 0.42, 0.31, 1.0], // #0b6b4f
    roughness: 0.25,
    metallic: 0.18,
  },
  {
    name: 'TierAcademic',
    geom: buildDiamondSlab({ halfWidth: 0.78, halfDepth: 0.52, thickness: 0.14, yCenter: 0.0 }),
    color: [0.239, 0.624, 0.482, 1.0], // #3d9f7b
    roughness: 0.2,
    metallic: 0.22,
  },
  {
    name: 'TierExcellence',
    geom: buildDiamondSlab({ halfWidth: 0.64, halfDepth: 0.43, thickness: 0.14, yCenter: 0.34 }),
    color: [0.663, 0.863, 0.776, 1.0], // #a9dcc6
    roughness: 0.16,
    metallic: 0.28,
  },
];

const bufferChunks = [];
const bufferViews = [];
const accessors = [];
const materials = [];
const meshes = [];
const nodes = [];
let byteOffset = 0;

function appendAligned(typedArray, target) {
  const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
  const pad = (4 - (raw.length % 4)) % 4;
  const viewIndex = bufferViews.length;
  bufferViews.push({
    buffer: 0,
    byteOffset,
    byteLength: raw.length,
    target,
  });
  bufferChunks.push(raw);
  if (pad > 0) {
    bufferChunks.push(Buffer.alloc(pad));
  }
  byteOffset += raw.length + pad;
  return viewIndex;
}

tiers.forEach((tier, idx) => {
  const posView = appendAligned(tier.geom.positions, 34962);
  const normView = appendAligned(tier.geom.normals, 34962);
  const idxView = appendAligned(tier.geom.indices, 34963);

  const posAcc = accessors.length;
  accessors.push({
    bufferView: posView,
    componentType: 5126,
    count: tier.geom.positions.length / 3,
    type: 'VEC3',
    min: tier.geom.min,
    max: tier.geom.max,
  });

  const normAcc = accessors.length;
  accessors.push({
    bufferView: normView,
    componentType: 5126,
    count: tier.geom.normals.length / 3,
    type: 'VEC3',
  });

  const idxAcc = accessors.length;
  accessors.push({
    bufferView: idxView,
    componentType: 5123,
    count: tier.geom.indices.length,
    type: 'SCALAR',
  });

  materials.push({
    name: `${tier.name}Material`,
    pbrMetallicRoughness: {
      baseColorFactor: tier.color,
      metallicFactor: tier.metallic,
      roughnessFactor: tier.roughness,
    },
  });

  meshes.push({
    name: `${tier.name}Mesh`,
    primitives: [
      {
        attributes: {
          POSITION: posAcc,
          NORMAL: normAcc,
        },
        indices: idxAcc,
        material: idx,
      },
    ],
  });

  nodes.push({
    name: tier.name,
    mesh: idx,
  });
});

const rootNodeIndex = nodes.length;
nodes.push({
  name: 'SaasAcademicEmblemRoot',
  children: [0, 1, 2],
});

const binBuffer = Buffer.concat(bufferChunks);

const gltfJson = {
  asset: {
    version: '2.0',
    generator: 'SAAS Academic 3D Asset Pipeline',
  },
  scene: 0,
  scenes: [{ name: 'SaasEmblemScene', nodes: [rootNodeIndex] }],
  nodes,
  meshes,
  materials,
  accessors,
  bufferViews,
  buffers: [{ byteLength: binBuffer.length }],
};

const jsonRaw = Buffer.from(JSON.stringify(gltfJson), 'utf8');
const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
const jsonChunkData =
  jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;

const totalLength = 12 + 8 + jsonChunkData.length + 8 + binBuffer.length;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); // "glTF"
header.writeUInt32LE(2, 4); // version 2
header.writeUInt32LE(totalLength, 8);

const jsonChunkHeader = Buffer.alloc(8);
jsonChunkHeader.writeUInt32LE(jsonChunkData.length, 0);
jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

const binChunkHeader = Buffer.alloc(8);
binChunkHeader.writeUInt32LE(binBuffer.length, 0);
binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  outFile,
  Buffer.concat([header, jsonChunkHeader, jsonChunkData, binChunkHeader, binBuffer]),
);

console.log(`Generated ${outFile} (${totalLength} bytes)`);
