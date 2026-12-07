// Parse OBJ geometry into WebGL buffers. Supports v/vt/vn/f and usemtl; negative
// (relative) indices are not supported. Material textures are loaded by the caller.

/**
 * Parse OBJ text into WebGL-ready arrays.
 * @param {string} text  Contents of an .obj file.
 * @returns {{positions: Float32Array, normals: Float32Array, uvs: Float32Array,
 *            indices: Uint32Array, hasUVs: boolean}}
 */
export function parseOBJ(text) {
  const filePositions = []; // [[x, y, z], ...]
  const fileUVs = [];       // [[u, v], ...]
  const fileNormals = [];   // [[x, y, z], ...]
  const faces = [];         // each face is a list of corners {v, vt, vn} (0-based; -1 = missing)
  let currentMaterial = null;

  // Splitting on \r?\n handles files saved on Windows (CRLF), like teapot.obj.
  const lines = text.split(/\r?\n/);
  for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
    const line = lines[lineNumber].trim();
    if (line === '' || line.startsWith('#')) continue;

    const parts = line.split(/\s+/);
    const keyword = parts[0];

    if (keyword === 'v') {
      filePositions.push([+parts[1], +parts[2], +parts[3]]);
    } else if (keyword === 'vt') {
      fileUVs.push([+parts[1], +parts[2]]);
    } else if (keyword === 'vn') {
      fileNormals.push([+parts[1], +parts[2], +parts[3]]);
    } else if (keyword === 'f') {
      const corners = parts.slice(1).map((token) => parseCorner(token, lineNumber + 1));
      faces.push({ corners, material: currentMaterial });
    } else if (keyword === 'usemtl') {
      currentMaterial = parts.slice(1).join(' ');
    }
    // Ignore groups, smoothing groups, and material-library declarations.
  }

  // Fan-triangulate each face.
  const triangles = []; // each triangle is [corner, corner, corner]
  for (const { corners, material } of faces) {
    for (let i = 1; i + 1 < corners.length; i++) {
      triangles.push({ corners: [corners[0], corners[i], corners[i + 1]], material });
    }
  }

  // Generate area-weighted smooth normals when the file has none.
  const needsComputedNormals = triangles.some(({ corners }) => corners.some((c) => c.vn < 0));
  const computedNormals = needsComputedNormals
    ? computeSmoothNormals(filePositions, triangles)
    : null;

  const hasUVs = fileUVs.length > 0;
  if (!hasUVs) {
    console.warn('OBJ file has no texture coordinates (vt). The model will be drawn ' +
                 'with the fallback color instead of a texture.');
  }

  // WebGL uses one index for position, UV, and normal, so split distinct OBJ corner
  // combinations into separate vertices.
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const vertexIdByKey = new Map();

  const groups = [];
  for (const { corners: tri, material } of triangles) {
    const start = indices.length;
    for (const corner of tri) {
      const key = `${corner.v}/${corner.vt}/${corner.vn}`;
      let id = vertexIdByKey.get(key);

      if (id === undefined) {
        id = positions.length / 3;
        vertexIdByKey.set(key, id);

        const p = lookup(filePositions, corner.v, 'position');
        positions.push(p[0], p[1], p[2]);

        const n = corner.vn >= 0 ? lookup(fileNormals, corner.vn, 'normal')
                                 : computedNormals[corner.v];
        normals.push(n[0], n[1], n[2]);

        if (corner.vt >= 0) {
          const t = lookup(fileUVs, corner.vt, 'texture coordinate');
          // Flip v to match WebGL's image origin.
          uvs.push(t[0], 1 - t[1]);
        } else {
          uvs.push(0, 0);
        }
      }
      indices.push(id);
    }
    if (groups.length && groups[groups.length - 1].material === material) groups[groups.length - 1].count += 3;
    else groups.push({ material, start, count: 3 });
  }

  // Center and scale models to fit in [-1, 1].
  normalizeToUnitCube(positions);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    groups,
    hasUVs,
  };
}

/** Parse one face corner like "12", "12/40", "12//7" or "12/40/7" into 0-based indices. */
function parseCorner(token, lineNumber) {
  const [v, vt, vn] = token.split('/');
  return {
    v: toIndex(v, lineNumber),
    vt: toIndex(vt, lineNumber),
    vn: toIndex(vn, lineNumber),
  };
}

/** OBJ indices start at 1; JavaScript arrays start at 0. Missing fields become -1. */
function toIndex(field, lineNumber) {
  if (field === undefined || field === '') return -1;
  const i = parseInt(field, 10);
  if (i < 0) {
    throw new Error(`OBJ line ${lineNumber}: negative (relative) indices are not supported.`);
  }
  return i - 1;
}

/** Read list[i], with an error message that points at the problem if the file is broken. */
function lookup(list, i, what) {
  const value = list[i];
  if (value === undefined) {
    throw new Error(`OBJ face refers to ${what} #${i + 1}, but the file only has ${list.length}.`);
  }
  return value;
}

/** Area-weighted smooth normal for every file position. */
function computeSmoothNormals(filePositions, triangles) {
  const sums = filePositions.map(() => [0, 0, 0]);

  for (const { corners: [a, b, c] } of triangles) {
    const pa = filePositions[a.v];
    const pb = filePositions[b.v];
    const pc = filePositions[c.v];
    // Face normal = (pb - pa) x (pc - pa). Counter-clockwise corners point it outward.
    const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const n = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    for (const corner of [a, b, c]) {
      const s = sums[corner.v];
      s[0] += n[0];
      s[1] += n[1];
      s[2] += n[2];
    }
  }

  return sums.map(([x, y, z]) => {
    const len = Math.hypot(x, y, z) || 1; // unused positions keep a zero normal
    return [x / len, y / len, z / len];
  });
}

/** Translate and scale positions (in place) so the bounding box is centered and its longest side is 2. */
function normalizeToUnitCube(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }

  const center = [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
  const longestSide = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  const scale = 2 / longestSide;

  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      positions[i + k] = (positions[i + k] - center[k]) * scale;
    }
  }
}
