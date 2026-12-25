/**
 * ============================================================================
 * Girasol (Helianthus annuus) — Filotaxis espiral de Vogel (1979)
 * ============================================================================
 * Modelo matemático basado estrictamente en:
 *   - Vogel, H. (1979). "A Better Way to Construct the Sunflower Head."
 *     Mathematical Biosciences, 44, 179–189.
 *   - Complementado por la síntesis de filotaxis en el corpus:
 *     Douady & Couder (1996, Part I), Pennybacker & Newell (2013),
 *     Kitazawa & Fujimoto (2015), y Swinton et al. (2016).
 *
 * Ecuaciones implementadas:
 *   - Ángulo de divergencia áureo (Vogel 1979, p. 181):
 *       g = (sqrt(5) - 1) / 2,   g^2 = (3 - sqrt(5)) / 2 ≈ 0.381966
 *       alpha = 2 * pi * g^2 = pi * (3 - sqrt(5)) ≈ 2.3999632 rad (137.508°)
 *   - Espiral primaria ciclotrónica de área constante por flósculo (Eq. 2):
 *       theta_n = n * alpha,     r_n = c * sqrt(n)   (a = c / sqrt(alpha))
 *   - Distancia mínima constante entre vecinos cercanos (Eq. 6):
 *       beta = 1.073 / g^2 ≈ 2.809,   d_m = sqrt(beta) * a ≈ 1.677 * a
 *   - Índices de transición de parastiquias de Fibonacci F_n (Tabla 1):
 *       k'_n = 0.178 * F_{n-1}^2,     k_n = 0.178 * F_{n-1} * F_n
 *   - Parámetro dinámico en el borde del capítulo (Douady & Couder, 1996):
 *       G_rim = 0.5 * ln(N / (N - 1))
 *   - Corona de lígulas (pétalos amarillos) en número de Fibonacci (34 en 2 anillos
 *     alternados) + cúpula suave del receptáculo y brácteas involucrales (21).
 *
 * Módulo matemático puro (sin dependencias de Three.js).
 */

export const PARAMS = {
  // Disco central (espiral ciclotrónica de Vogel, 1979)
  numFlorets: 380,                         // N ≈ 380 flósculos (exhibe parastiquias 21, 34 y 55)
  goldenAngle: Math.PI * (3 - Math.sqrt(5)), // alpha = pi*(3 - sqrt(5)) ≈ 2.3999632 rad (137.508°)
  c: 0.052,                                // Factor radial r_n = c * sqrt(n) -> R_disk ≈ 1.014
  domeHeight: 0.24,                        // Elevación suave parabólica/esférica de la cúpula central
  floretRadius: 0.044,                     // Radio base de cada flósculo (empaquetado de área constante)
  angleNoiseRad: 0.0,                      // Ruido angular opcional (0 = red ideal de Vogel 1979)

  // Corona de lígulas (pétalos amarillos en número de Fibonacci: 34 en 2 anillos alternados)
  numRayPetals: 34,                        // Fibonacci F_9 = 34 (2 anillos alternados de 17 + 17)
  rayLength: 0.94,                         // Longitud media de cada lígula amarilla
  rayMaxHalfWidth: 0.145,                  // Semiancho máximo de cada lígula
  rayArchHeight: 0.14,                     // Arqueamiento longitudinal suave de la lígula
  rayUSegs: 14,
  rayVSegs: 6,

  // Cáliz / brácteas involucrales detrás del capítulo (Fibonacci F_8 = 21)
  numInvolucreBracts: 21,
};

const FIBONACCI = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233];

/**
 * Calcula los observables analíticos de Vogel (1979) y Douady & Couder (1996)
 * para el capítulo configurado en `params`.
 */
export function computeVogelDiagnostics(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const N = Math.max(10, Math.round(p.numFlorets));
  const g = (Math.sqrt(5) - 1) / 2;
  const g2 = g * g;
  const vogelBeta = 1.073 / g2; // ≈ 2.809 (Vogel 1979, Eq. 6)
  const a = p.c / Math.sqrt(p.goldenAngle);
  const minNeighborDist = Math.sqrt(vogelBeta) * a; // 1.677 * a
  const diskRadius = p.c * Math.sqrt(N);

  // Índice óptimo de parastiquia en el borde: x_m = sqrt(2 * beta * N) ≈ 2.37 * sqrt(N)
  const xmRim = Math.sqrt(2 * vogelBeta * N);
  let domIdx = 6;
  for (let i = 2; i < FIBONACCI.length - 1; i++) {
    if (FIBONACCI[i] <= xmRim && xmRim <= FIBONACCI[i + 1]) {
      domIdx = i;
      break;
    }
  }
  const parastichyPair = [FIBONACCI[domIdx], FIBONACCI[domIdx + 1]];

  // Parámetro adimensional G de Douady & Couder (1996) al inicio del capítulo
  const douadyGRim = 0.5 * Math.log(N / Math.max(1, N - 1));

  return {
    numFlorets: N,
    goldenAngleRad: p.goldenAngle,
    goldenAngleDeg: (p.goldenAngle * 180) / Math.PI,
    gSquared: g2,
    vogelBeta,
    minNeighborDist,
    diskRadius,
    xmRim,
    dominantParastichies: parastichyPair,
    douadyGRim,
    numRayPetals: p.numRayPetals,
  };
}

/**
 * Genera el arreglo de N flósculos del disco central según Vogel (1979):
 *   theta_n = n * alpha,  r_n = c * sqrt(n)
 * con perfil en cúpula parabólica suave y gradiente cromático madurativo
 * desde café oscuro / verde oliva en el centro joven hacia marrón cálido y ocre dorado en el borde.
 */
export function generateSunflowerDisk(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const N = Math.max(1, Math.round(p.numFlorets));
  const diskRadius = p.c * Math.sqrt(N);
  const florets = [];

  for (let n = 1; n <= N; n++) {
    // Ruido determinista opcional (0 en la red ideal de Vogel)
    const jitter = p.angleNoiseRad > 0 ? p.angleNoiseRad * Math.sin(n * 12.9898) : 0;
    const theta = n * p.goldenAngle + jitter;
    const r = p.c * Math.sqrt(n);
    const rho = diskRadius > 1e-6 ? r / diskRadius : 0; // [0, 1]

    // Cúpula parabólica/esférica suave en Y: elevada en el centro y descendiendo hacia el borde
    const y = p.domeHeight * (1 - 0.88 * rho * rho) - 0.04 * Math.pow(rho, 4);

    // Normal de la cúpula para orientar cada flósculo perpendicular a la superficie
    const dyDr = (-2 * 0.88 * p.domeHeight * r) / (diskRadius * diskRadius);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const invNorm = 1 / Math.hypot(dyDr, 1);
    const nx = -dyDr * cosT * invNorm;
    const ny = 1 * invNorm;
    const nz = -dyDr * sinT * invNorm;

    // Tamaño de empaquetado casi constante (Vogel: área constante por semilla)
    // con ligero engrosamiento en los flósculos periféricos ya abiertos en antesis
    const scaleXZ = p.floretRadius * (0.78 + 0.34 * Math.pow(rho, 0.8));
    const scaleY = p.floretRadius * (0.65 + 0.65 * Math.pow(rho, 1.4));

    // Gradiente botánico de Helianthus annuus:
    // centro joven (rho < 0.32): café muy oscuro con matiz verde oliva
    // zona intermedia (0.32..0.76): marrón cacao cálido / siena tostado
    // anillo maduro en floración (rho > 0.76): ocre dorado luminoso de polen
    let rCol, gCol, bCol;
    if (rho < 0.36) {
      const t = rho / 0.36;
      rCol = 0.14 + 0.14 * t;
      gCol = 0.16 + 0.02 * t;
      bCol = 0.06 + 0.01 * t;
    } else if (rho < 0.78) {
      const t = (rho - 0.36) / 0.42;
      rCol = 0.28 + 0.24 * t;
      gCol = 0.18 + 0.14 * t;
      bCol = 0.07 + 0.02 * t;
    } else {
      const t = (rho - 0.78) / 0.22;
      rCol = 0.52 + 0.40 * t;
      gCol = 0.32 + 0.38 * t;
      bCol = 0.09 + 0.06 * t;
    }

    // Pequeña variación orgánica por flósculo para realzar las espirales de Fibonacci
    const microVar = 0.035 * Math.sin(n * 1.6180339);
    florets.push({
      n,
      theta,
      r,
      rho,
      position: [r * cosT, y, r * sinT],
      normal: [nx, ny, nz],
      scale: [scaleXZ, scaleY, scaleXZ],
      color: [
        Math.min(1, Math.max(0, rCol + microVar)),
        Math.min(1, Math.max(0, gCol + microVar * 0.8)),
        Math.min(1, Math.max(0, bCol + microVar * 0.3)),
      ],
    });
  }

  return { florets, diskRadius, diagnostics: computeVogelDiagnostics(p) };
}

/**
 * Construye la malla compartida de una lígula (pétalo amarillo de girasol):
 * forma lanceolada acuminada, ligeramente arqueada con dos surcos longitudinales
 * sutiles y gradiente de color desde amarillo ámbar en la base a dorado brillante en la punta.
 */
export function buildRayPetalMesh(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const uSegs = p.rayUSegs;
  const vSegs = p.rayVSegs;

  const numVerts = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const colors = new Float32Array(numVerts * 3);
  const indices = [];

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs; // 0 = unión al disco, 1 = punta del pétalo
    // Silueta lanceolada de lígula de Helianthus annuus
    const widthEnv = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.78);
    const halfW = p.rayMaxHalfWidth * widthEnv;
    const xDist = u * p.rayLength;

    // Arqueamiento suave hacia arriba y ligera caída elegante en la punta
    const yArch = p.rayArchHeight * Math.sin(u * Math.PI * 0.82) - 0.12 * u * u;

    for (let j = 0; j <= vSegs; j++) {
      const vFrac = j / vSegs;
      const v = vFrac * 2 - 1; // [-1, 1]
      const z = v * halfW;

      // Suave acanalado longitudinal típico de las lígulas de girasol
      const ridge = 0.016 * Math.cos(v * Math.PI * 2.0) * Math.sin(u * Math.PI);
      const cup = 0.022 * (1 - v * v) * Math.sin(u * Math.PI);

      positions[ptr++] = xDist;
      positions[ptr++] = yArch + ridge - cup;
      positions[ptr++] = z;

      uvs[uvPtr++] = u;
      uvs[uvPtr++] = vFrac;

      // Gradiente cromático: amarillo ámbar/miel cálido en la base -> amarillo dorado luminoso en la punta
      const tipBright = Math.pow(u, 0.75);
      const edgeHighlight = Math.abs(v) * 0.04;
      const rCol = 0.94 + 0.06 * tipBright;
      const gCol = 0.56 + 0.32 * tipBright + edgeHighlight;
      const bCol = 0.04 + 0.14 * Math.pow(u, 1.4);

      colors[colPtr++] = Math.min(1, rCol);
      colors[colPtr++] = Math.min(1, gCol);
      colors[colPtr++] = Math.min(1, bCol);
    }
  }

  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * (vSegs + 1) + j;
      const b = (i + 1) * (vSegs + 1) + j;
      const c = (i + 1) * (vSegs + 1) + (j + 1);
      const d = i * (vSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  return { positions, uvs, colors, indices };
}

/**
 * Calcula las transformaciones de la corona de lígulas (34 pétalos de Fibonacci)
 * dispuestas en 2 anillos alternados con variación orgánica determinista de tamaño y tono.
 */
export function generateRayCrown(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const diskRadius = p.c * Math.sqrt(p.numFlorets);
  const count = Math.max(8, Math.round(p.numRayPetals));
  const rays = [];

  for (let i = 0; i < count; i++) {
    const isInnerRing = i % 2 === 0;
    const baseAngle = (i * Math.PI * 2) / count;
    // Ligera perturbación orgánica determinista
    const jitterAngle = 0.025 * Math.sin(i * 2.71828);
    const azimuth = baseAngle + jitterAngle;

    const rAttach = diskRadius * (isInnerRing ? 0.92 : 0.97);
    const yAttach = isInnerRing ? 0.035 : -0.02;

    // Anillo interno ligeramente más erguido; anillo externo ligeramente más abierto
    const pitch = (isInnerRing ? 0.16 : -0.06) + 0.06 * Math.sin(i * 1.9);
    const roll = 0.08 * Math.cos(i * 3.1);

    const lenScale = (isInnerRing ? 0.94 : 1.04) + 0.09 * Math.sin(i * 2.3);
    const widScale = 0.96 + 0.12 * Math.cos(i * 1.7);

    // Variación cálida sutil del color de instancia (multiplica el gradiente ámbar->oro)
    const warmth = 0.95 + 0.05 * Math.sin(i * 1.3);
    const tint = isInnerRing
      ? [1.0, 0.98 * warmth, 0.92]
      : [1.0, 0.92 * warmth, 0.82];

    rays.push({
      index: i,
      isInnerRing,
      azimuth,
      position: [rAttach * Math.cos(azimuth), yAttach, rAttach * Math.sin(azimuth)],
      pitch,
      roll,
      scale: [lenScale, 1.0, widScale],
      tint,
    });
  }

  return rays;
}

/**
 * Genera la malla de una bráctea verde del involucro (copa trasera del girasol).
 */
export function buildBractMesh() {
  const uSegs = 8;
  const vSegs = 4;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    const w = 0.16 * Math.sin(Math.PI * Math.pow(u, 0.65));
    const x = u * 0.58;
    const y = -0.14 * u + 0.08 * Math.sin(u * Math.PI);
    for (let j = 0; j <= vSegs; j++) {
      const v = (j / vSegs) * 2 - 1;
      positions.push(x, y, v * w);
      colors.push(0.14 + 0.05 * u, 0.36 + 0.08 * u, 0.15 + 0.03 * u);
    }
  }
  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * (vSegs + 1) + j;
      const b = (i + 1) * (vSegs + 1) + j;
      const c = (i + 1) * (vSegs + 1) + (j + 1);
      const d = i * (vSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    indices,
  };
}
