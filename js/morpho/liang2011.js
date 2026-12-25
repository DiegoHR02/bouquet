/**
 * ============================================================================
 * Carta 1 — Lirio (Lilium casablanca): Apertura por crecimiento marginal
 * ============================================================================
 * Modelo matemático basado estrictamente en:
 *   Liang, H., & Mahadevan, L. (2011).
 *   "Growth, geometry, and mechanics of a blooming lily."
 *   PNAS, 108(14), 5516–5521. DOI: 10.1073/pnas.1007808108
 *
 * Ecuaciones implementadas:
 *   - Crecimiento marginal longitudinal:
 *       eps_xx^g(y) = g * (y / b)^n + edgeExpAmp * exp(-(b - |y|) / edgeDecay)
 *   - Longitud intrínseca de la lámina elíptica lenticular:
 *       L = (a * b / t0) * sqrt((1 - nu^2) / (4 + 2*nu + 5*(a^2/b^2 + b^2/a^2)))
 *   - Ecuaciones algebraicas acopladas de FvK (Eqs. 11–13):
 *       kXBar * kYBar - kX0Bar * kY0Bar = -beta - betaG
 *       (1 + nu - beta) * (kXBar + kYBar) = (1 + nu) * (kX0Bar + kY0Bar)
 *       (1 - nu + beta) * (kXBar - kYBar) = (1 - nu) * (kX0Bar - kY0Bar)
 *   - Bifurcación tridente exacta para m = 1 (kX0Bar = kY0Bar = k0Bar):
 *       betaG* = (1 - nu) + 0.25 * (1 - nu) * (3 + nu) * k0Bar^2
 *   - Polinomio quíntico exacto en beta para 0 <= m < 1 (Eq. 21).
 *
 * Módulo matemático puro (sin dependencias de Three.js).
 */

export const PARAMS = {
  // Geometría de la lámina lenticular (Fig. 4 de Liang & Mahadevan, 2011)
  a: 3.0,              // Semieje longitudinal
  b: 1.0,              // Semieje transversal
  t0: 0.1,             // Espesor central de la lámina lenticular
  nu: 0.3,             // Razón de Poisson

  // Curvaturas naturales adimensionales (k_i_bar = k_i * L)
  kappaX0Bar: 0.55,    // Curvatura longitudinal natural (m = kX0Bar / kY0Bar)
  kappaY0Bar: 1.0,     // Curvatura transversal natural

  // Parámetro adimensional de crecimiento marginal beta_g = 2g / b_bar^2
  betaG: 1.55,

  // Perfil de crecimiento marginal para arrugas de borde (simulación discreta p. 5518)
  g: 0.35,             // Amplitud polinómica de crecimiento marginal
  n: 4,                // Exponente del perfil (y/b)^n (Liang & Mahadevan usan n=4)
  edgeExpAmp: 0.45,    // Peso del término exponencial exp(-(b - |y|)/ell)
  edgeDecay: 0.22,     // Escala de decaimiento del borde
  rippleWaves: 6.0,    // Número de ondas marginales (~1.5 cm en pétalo de 10 cm)
  rippleScale: 0.085,  // Amplitud geométrica de las ondulaciones marginales

  // Anatomía de Lilium casablanca (3 pétalos internos + 3 sépalos externos)
  numInnerPetals: 3,
  numOuterSepals: 3,
  petalLength: 2.35,   // Longitud visual escalada (mantiene relación a/b)
  uSegments: 44,
  vSegments: 24,
};

/**
 * Longitud característica L de la cáscara elíptica lenticular (p. 5519).
 */
export function computeIntrinsicLength(p = PARAMS) {
  const { a, b, t0, nu } = p;
  const r2 = (a * a) / (b * b) + (b * b) / (a * a);
  const lambda = (1 - nu * nu) / (4 + 2 * nu + 5 * r2);
  return Math.sqrt(lambda) * (a * b) / t0;
}

/**
 * Umbral crítico exacto de bifurcación tridente para m = 1 (p. 5519).
 */
export function computePitchforkThreshold(kappa0Bar, nu = PARAMS.nu) {
  return (1 - nu) + 0.25 * (1 - nu) * (3 + nu) * kappa0Bar * kappa0Bar;
}

/**
 * Perfil de deformación de crecimiento marginal longitudinal:
 *   eps_xx^g(y) = g * (|y|/b)^n + edgeExpAmp * exp(-(b - |y|) / edgeDecay)
 */
export function growthStrainProfile(yNorm, p = PARAMS) {
  const absY = Math.min(1, Math.abs(yNorm));
  const poly = p.g * Math.pow(absY, p.n);
  const edge = p.edgeExpAmp * Math.exp(-(1 - absY) / Math.max(0.04, p.edgeDecay));
  return poly + edge;
}

/**
 * Resuelve el polinomio quíntico exacto (Eq. 21) o la bifurcación exacta (m = 1)
 * para obtener el estado deformado (beta, kXBar, kYBar).
 */
export function solveLenticularShell(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const { nu, kappaX0Bar, kappaY0Bar, betaG } = p;

  const L = computeIntrinsicLength(p);
  const bBar = p.b / L;
  const m = kappaY0Bar > 1e-8 ? kappaX0Bar / kappaY0Bar : 1.0;
  const alphaCoupling = kappaX0Bar * kappaY0Bar;
  const betaGCritSpherical = computePitchforkThreshold(kappaY0Bar, nu);
  // Estimación del crossover efectivo para m < 1 (Fig. 4E)
  const betaGCrossover =
    (1 - nu) * (0.45 + 0.55 * m) + 0.25 * (1 - nu) * (3 + nu) * alphaCoupling;

  let beta = 0;
  let kappaXBar = kappaX0Bar;
  let kappaYBar = kappaY0Bar;

  // Caso 1: Pétalo inicialmente esférico (m ≈ 1) — solución analítica exacta Eqs. 17–20
  if (Math.abs(kappaX0Bar - kappaY0Bar) < 1e-5) {
    const k0 = kappaY0Bar;
    const betaGStar = computePitchforkThreshold(k0, nu);
    if (betaG >= betaGStar) {
      beta = nu - 1;
      const root = Math.sqrt(Math.max(0, betaG - betaGStar));
      kappaXBar = 0.5 * (1 + nu) * k0 - root;
      kappaYBar = 0.5 * (1 + nu) * k0 + root;
    } else {
      // Resolver cúbica Eq. 17: (kx - k0)(kx(kx + k0) + 1 + nu) + betaG * kx = 0
      const fCubic = (kx) =>
        (kx - k0) * (kx * (kx + k0) + 1 + nu) + betaG * kx;
      let lo = 1e-4;
      let hi = Math.max(k0 + 2.0, 2.0);
      for (let iter = 0; iter < 60; iter++) {
        const mid = 0.5 * (lo + hi);
        if (fCubic(mid) > 0) hi = mid;
        else lo = mid;
      }
      kappaXBar = 0.5 * (lo + hi);
      kappaYBar = kappaXBar;
      beta = (1 + nu) * (1 - k0 / kappaXBar);
    }

    return {
      L,
      bBar,
      m,
      alphaCoupling,
      betaG,
      betaGStar,
      beta,
      kappaXBar,
      kappaYBar,
      regime: betaG >= betaGStar ? 'Flexión (post-pandeo)' : 'Estiramiento (pre-pandeo)',
      openingFraction: Math.min(1, Math.max(0, (kappaX0Bar - kappaXBar) / (kappaX0Bar + 1.4))),
    };
  }

  // Caso 2: Pétalo no esférico general (0 <= m < 1) — Quíntica exacta Eq. (21)
  const S0 = kappaX0Bar + kappaY0Bar;
  const D0 = kappaX0Bar - kappaY0Bar;
  const P0 = kappaX0Bar * kappaY0Bar;

  // Q(beta) = 0 para beta en (nu - 1, 1 + nu)
  const quintic = (bVal) => {
    const tPlus = 1 + nu - bVal;
    const tMinus = 1 - nu + bVal;
    return (
      tPlus * tPlus * (
        4 * tMinus * tMinus * (P0 - bVal - betaG) +
        (1 - nu) * (1 - nu) * D0 * D0
      ) -
      tMinus * tMinus * (1 + nu) * (1 + nu) * S0 * S0
    );
  };

  // En el límite bVal -> (nu - 1)+, tMinus -> 0+ y Q(bVal) > 0.
  // En el límite bVal -> (1 + nu)-, tPlus -> 0+ y Q(bVal) < 0.
  // Por continuidad existe una única raíz física en (nu - 1, 1 + nu).
  let lo = nu - 1 + 1e-7;
  let hi = 1 + nu - 1e-7;
  let fLo = quintic(lo);
  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lo + hi);
    const fMid = quintic(mid);
    if (fMid === 0) {
      lo = hi = mid;
      break;
    }
    if ((fLo > 0 && fMid > 0) || (fLo < 0 && fMid < 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
    }
  }
  beta = 0.5 * (lo + hi);

  const sumK = ((1 + nu) / (1 + nu - beta)) * S0;
  const diffK = ((1 - nu) / (1 - nu + beta)) * D0;
  kappaXBar = 0.5 * (sumK + diffK);
  kappaYBar = 0.5 * (sumK - diffK);

  return {
    L,
    bBar,
    m,
    alphaCoupling,
    betaG,
    betaGStar: betaGCrossover,
    betaGCritSpherical,
    beta,
    kappaXBar,
    kappaYBar,
    regime: betaG >= betaGCrossover ? 'Dominado por flexión (apertura)' : 'Dominado por estiramiento (yema)',
    openingFraction: Math.min(1, Math.max(0, (kappaX0Bar - kappaXBar) / (kappaX0Bar + 1.65))),
  };
}

/**
 * Genera la malla 3D de un solo pétalo o sépalo de Lilium casablanca
 * integrando las curvaturas resueltas (kXBar, kYBar) sobre la lámina elíptica
 * con ondulaciones marginales localizadas por exp(-(b - |y|)).
 */
export function buildLilyPetalMesh(params = PARAMS, options = {}) {
  const p = { ...PARAMS, ...params };
  const isInner = options.isInner !== undefined ? options.isInner : true;
  const sol = options.solution || solveLenticularShell(p);

  const uSegs = p.uSegments;
  const vSegs = p.vSegments;
  const length = p.petalLength * (isInner ? 1.0 : 0.96);
  const maxHalfWidth = length * (p.b / p.a) * (isInner ? 1.12 : 0.92);

  // Curvatura longitudinal efectiva (positiva = cóncava hacia el eje del capullo; negativa = invertida hacia afuera)
  // En la yema cerrada (betaG = 0), kX > 0 curva el pétalo hacia adentro; al crecer betaG, kX cruza 0 y se vuelve negativa.
  const kLong = (sol.kappaXBar / Math.max(0.5, sol.L)) * 1.95;
  const kLat = (sol.kappaYBar / Math.max(0.5, sol.L)) * 1.35;

  // Inclinación basal (rotación basal menor mencionada por Bieleski 2000 / Liang 2011)
  const basalTilt = 0.16 + 0.42 * sol.openingFraction + (isInner ? -0.05 : 0.06);

  // Amplitud de ondulaciones marginales: en L. casablanca los pétalos internos
  // ya exhiben bordes arrugados antes de la apertura completa; los externos al final.
  const rippleOnset = isInner ? 0.35 * sol.betaGStar : 0.85 * sol.betaGStar;
  const rippleActivation = Math.max(0, (p.betaG - rippleOnset) / Math.max(0.4, 2.2 - rippleOnset));
  const rippleStrength = p.rippleScale * Math.min(1.4, Math.sqrt(rippleActivation)) * (isInner ? 1.15 : 0.78);

  // Integración isométrica del nervio central (arc-length s en [0, length])
  const spineR = new Float32Array(uSegs + 1);
  const spineY = new Float32Array(uSegs + 1);
  const spineTanR = new Float32Array(uSegs + 1);
  const spineTanY = new Float32Array(uSegs + 1);

  let rCur = isInner ? 0.06 : 0.095;
  let yCur = 0.0;
  // Ángulo polar respecto al eje vertical Y (0 = vertical arriba, pi/2 = horizontal afuera)
  let theta = basalTilt;
  const ds = length / uSegs;

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    spineR[i] = rCur;
    spineY[i] = yCur;
    spineTanR[i] = Math.sin(theta);
    spineTanY[i] = Math.cos(theta);

    // En la punta del lirio el crecimiento marginal distal (Fig. 3A: sube hasta 49% en x=10 cm)
    // intensifica la reversión de curvatura hacia afuera.
    const distalWeight = 0.55 + 0.9 * Math.sin(u * Math.PI * 0.85);
    const dTheta = -kLong * distalWeight * ds;
    theta += dTheta;
    rCur += Math.sin(theta) * ds;
    yCur += Math.cos(theta) * ds;
  }

  const numVerts = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const colors = new Float32Array(numVerts * 3);
  const indices = [];

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    // Perfil elíptico acuminado tipo Lilium casablanca
    const widthProfile = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.84)), 0.78);
    const halfW = maxHalfWidth * widthProfile;

    // Normal hacia el interior del capullo (perpendicular a la tangente del nervio central)
    const tr = spineTanR[i];
    const ty = spineTanY[i];
    const nr = -ty; // apunta hacia el eje cuando theta = 0 (tr=0, ty=1 -> nr=-1)
    const ny = tr;

    for (let j = 0; j <= vSegs; j++) {
      const v = (j / vSegs) * 2 - 1; // [-1, 1]
      const absV = Math.abs(v);
      const yCoord = v * halfW;

      // Curvatura transversal acoplada (kLat > 0 abraza hacia adentro)
      // Con perfil lenticular t = t0(1 - x^2/a^2 - y^2/b^2)
      const transverseDeflection = 0.5 * kLat * yCoord * yCoord * (0.4 + 0.6 * (1 - 0.35 * u));

      // Nervadura central sutil (surco en pétalos internos según Fig. 1B)
      const midribGroove = (isInner ? -0.022 : 0.014) * Math.exp(-absV * absV * 36) * Math.sin(u * Math.PI);

      // Ondulaciones marginales inducidas por eps_xx^g(y) = g(y/b)^n + exp(-(b - |y|)/decay)
      const edgeStrain = growthStrainProfile(absV, p);
      const centerStrain = growthStrainProfile(0, p);
      const excessEdge = Math.max(0, edgeStrain - centerStrain);
      const rippleEnv = Math.sin(Math.PI * u) * Math.pow(absV, 2.2);
      const phase = u * p.rippleWaves * Math.PI * 2 + (v < 0 ? 0.35 : 0);
      const ripple = rippleStrength * excessEdge * rippleEnv * Math.sin(phase);

      const normalDisp = transverseDeflection + midribGroove + ripple;

      // Coordenadas locales del pétalo: X = radial, Y = altura, Z = transversal
      const px = spineR[i] + nr * normalDisp;
      const py = spineY[i] + ny * normalDisp;
      const pz = yCoord * (1 - 0.08 * kLat * Math.abs(yCoord));

      positions[ptr++] = px;
      positions[ptr++] = py;
      positions[ptr++] = pz;

      uvs[uvPtr++] = u;
      uvs[uvPtr++] = (v + 1) * 0.5;

      // Coloración botánica fiel a Lilium casablanca:
      // base verde-lima suave (yema joven / nectario), lámina blanco marfil luminoso,
      // sutiles papilas doradas/rosadas en la garganta y nervio central verde pálido
      const baseGreen = Math.exp(-u * 5.5);
      const midribTint = Math.exp(-absV * absV * 28) * Math.exp(-u * 1.4);
      const edgeGlow = Math.pow(absV, 3.0) * Math.min(1, rippleActivation);

      const rCol = 0.96 - 0.24 * baseGreen - 0.06 * midribTint + 0.03 * edgeGlow;
      const gCol = 0.97 - 0.06 * baseGreen - 0.01 * midribTint - 0.02 * edgeGlow;
      const bCol = 0.94 - 0.36 * baseGreen - 0.14 * midribTint + 0.04 * edgeGlow;

      colors[colPtr++] = Math.min(1, Math.max(0, rCol));
      colors[colPtr++] = Math.min(1, Math.max(0, gCol));
      colors[colPtr++] = Math.min(1, Math.max(0, bCol));
    }
  }

  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const aIdx = i * (vSegs + 1) + j;
      const bIdx = (i + 1) * (vSegs + 1) + j;
      const cIdx = (i + 1) * (vSegs + 1) + (j + 1);
      const dIdx = i * (vSegs + 1) + (j + 1);
      indices.push(aIdx, bIdx, dIdx);
      indices.push(bIdx, cIdx, dIdx);
    }
  }

  return { positions, uvs, colors, indices };
}

/**
 * Construye la flor completa de Lilium casablanca (3 pétalos internos + 3 sépalos externos)
 * y devuelve las mallas junto con los observables físicos exactos.
 */
export function generateLilyFlower(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const solution = solveLenticularShell(p);

  const innerPetal = buildLilyPetalMesh(p, { isInner: true, solution });
  const outerSepal = buildLilyPetalMesh(p, { isInner: false, solution });

  const tepals = [];
  for (let k = 0; k < p.numInnerPetals; k++) {
    tepals.push({
      mesh: innerPetal,
      azimuth: (k * 2 * Math.PI) / p.numInnerPetals,
      yOffset: 0.03,
      isInner: true,
    });
  }
  for (let k = 0; k < p.numOuterSepals; k++) {
    tepals.push({
      mesh: outerSepal,
      azimuth: ((k + 0.5) * 2 * Math.PI) / p.numOuterSepals,
      yOffset: 0.0,
      isInner: false,
    });
  }

  return {
    tepals,
    solution,
    diagnostics: {
      betaG: solution.betaG,
      betaGStar: solution.betaGStar,
      elasticStrainBeta: solution.beta,
      kappaXBar: solution.kappaXBar,
      kappaYBar: solution.kappaYBar,
      shapeRatioM: solution.m,
      couplingAlpha: solution.alphaCoupling,
      edgeGrowthMax: growthStrainProfile(1.0, p),
      midribGrowth: growthStrainProfile(0.0, p),
      regime: solution.regime,
    },
  };
}
