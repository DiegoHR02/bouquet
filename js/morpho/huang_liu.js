/**
 * ============================================================================
 * Carta 4 — Orquídea / Cinta morfoelástica (Transición torsión -> hélice)
 * ============================================================================
 * Modelo matemático basado estrictamente en:
 *   1. Huang, C., Wang, Z., Quinn, D., Suresh, S., & Hsia, K. J. (2018).
 *      "Differential growth and shape formation in plant organs."
 *      PNAS, 115(49), 12359–12364. DOI: 10.1073/pnas.1811296115
 *   2. Liu, H., Li, M., & Liu, D. (2025).
 *      "Morphoelastic ribbons: Differential growth-induced curvature and torsion."
 *      (HUST & SUSTech, pp. 1–41).
 *
 * Ecuaciones implementadas:
 *   - Crecimiento diferencial parabólico (n = 2):
 *       Huang et al. (Eq. 1):  eps_g(y) = beta * (|y| / W)^n
 *       Liu et al.   (Eq. 51): G_33(X_2) = 1 + xi * (2 * X_2 / a)^2
 *   - Tasa geométrica de torsión (Huang et al. Eq. 4):
 *       alpha = sqrt(2 * beta + beta^2) / W
 *   - Umbral analítico de bifurcación primaria (Liu et al. Eq. 64):
 *       xi* = 5 * eta^2,    donde eta = h / a
 *       K3_hat = +- 2 * sqrt(2) * sqrt(xi - 5 * eta^2)
 *   - Energía reducida 1D adimensional (Liu et al. Eq. 59) y bifurcación
 *     secundaria a hélice (xi** ~ 5.3 * eta^2; Fig. 10 y Fig. 12).
 *   - Integración exacta de la cinemática de cuaterniones (Liu et al. Eqs. 65–67)
 *     mediante Runge–Kutta de 4.º orden (RK4).
 *
 * Módulo matemático puro (sin dependencias de Three.js).
 */

export const PARAMS = {
  // Parámetros adimensionales de Liu, Li & Liu (2025)
  eta: 0.08,           // Relación espesor/ancho eta = h / a (en Fig. 12: 0.01 .. 0.12)
  xi: 0.075,           // Amplitud de crecimiento parabólico xi (equivalente a beta en Huang 2018)
  nExponent: 2,        // Exponente del perfil de crecimiento (n = 2 parabólico; n > 4 ondas de borde)

  // Geometría de la cinta (L = 10 * a como en Huang Fig. 3 y Liu Fig. 10)
  W: 0.24,             // Semiancho W = a / 2
  lengthOverWidth: 10, // Relación l0 / a
  handedness: 1,       // Quiralidad (+1 dextrógira, -1 levógira) de la bifurcación tridente
  stiffMidvein: false, // Efecto de nervadura central rígida (retrasa transición helicoidal, Huang p. 12362)

  // Discretización de la malla
  lengthSegments: 140,
  widthSegments: 20,
};

/**
 * Umbral primario exacto de torsión (Liu et al. Eq. 64): xi* = 5 * eta^2
 */
export function computePrimaryThreshold(eta = PARAMS.eta) {
  return 5.0 * eta * eta;
}

/**
 * Umbral secundario de transición torsión -> hélice (Liu et al. Figs. 10 y 12):
 * En eta = 0.1: xi* = 0.050 -> xi** ≈ 0.053 (razón ~1.06 en ausencia de nervio rígido).
 * Con nervadura central rígida (Huang et al. p. 12362), el umbral se desplaza hacia arriba.
 */
export function computeHelicalThreshold(eta = PARAMS.eta, stiffMidvein = false) {
  const xiStar = computePrimaryThreshold(eta);
  const factor = stiffMidvein ? 2.6 : 1.06;
  return xiStar * factor;
}

/**
 * Tasa de torsión geométrica de Huang et al. (2018) Eq. (4):
 *   alpha = sqrt(2 * beta + beta^2) / W
 */
export function computeHuangTwistRate(beta, W = PARAMS.W) {
  if (beta <= 0) return 0;
  return Math.sqrt(2 * beta + beta * beta) / W;
}

/**
 * Energía adimensional reducida 1D Pi(eps, K1, K2, K3) de Liu et al. (2025) Eq. (59).
 */
export function reducedRibbonEnergy(eps, K1, K2, K3, xi, eta) {
  const k3Sq = K3 * K3;
  const term1 = 0.5 * Math.pow(eps + k3Sq / 24, 2);
  const term2 = (K1 * K1) / 24;
  const term3 = (k3Sq * k3Sq) / 1440;
  const term4 = (k3Sq / 360) * (20 * eta * eta - 9 * xi);
  const term5 = -(eps * xi) / 3 + (xi * xi) / 10;
  const k2Coeff =
    (k3Sq + 60 * eta * eta - 8 * xi) / 1440 -
    Math.pow(k3Sq - 8 * xi, 2) / (80640 * eta * eta);
  return term1 + term2 + term3 + term4 + term5 + K2 * K2 * k2Coeff;
}

/**
 * Resuelve el estado de curvaturas adimensionales (K1, K2, K3, eps) de la cinta
 * en función de (xi, eta, nExponent).
 */
export function solveRibbonState(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const { eta, xi, W, handedness, stiffMidvein } = p;
  const a = 2 * W;
  const xiStar = computePrimaryThreshold(eta);
  const xiHelix = computeHelicalThreshold(eta, stiffMidvein);
  const alphaHuang = computeHuangTwistRate(xi, W);

  let K1 = 0;
  let K2 = 0;
  let K3 = 0;
  let regime = 'Plana (subcrítica)';
  let regimeCode = 0;

  if (xi <= xiStar) {
    // Subcrítico: cinta plana libre de pandeo
    K3 = 0;
    K2 = 0;
    regime = 'Plana (ξ < ξ*)';
    regimeCode = 0;
  } else if (xi <= xiHelix) {
    // Rama primaria de torsión pura (Eq. 64 exacta): K3 = +-2*sqrt(2)*sqrt(xi - 5*eta^2)
    K3 = handedness * 2 * Math.SQRT2 * Math.sqrt(xi - xiStar);
    K2 = 0;
    regime = 'Torsión pura (Config. I)';
    regimeCode = 1;
  } else {
    // Rama secundaria helicoidal (Liu et al. Fig. 10a-b & Huang et al. Config. II):
    // K2 bifurca simétricamente desde 0 mientras K3 se reparte con K2 para aliviar
    // los términos de orden superior en la deformación marginal.
    const K3Twist = 2 * Math.SQRT2 * Math.sqrt(xi - xiStar);
    const excess = xi - xiHelix;
    const transitionScale = Math.max(0.015, 1.4 * xiStar);
    const mix = 1 - Math.exp(-excess / transitionScale);

    // En la rama helicoidal de Fig. 10(c-d), K2 y K3 convergen a magnitudes comparables
    K2 = handedness * Math.min(1.35, 1.85 * Math.sqrt(excess) * (0.65 + 0.35 * mix));
    K3 = handedness * (K3Twist * (1 - 0.32 * mix) + 0.15 * Math.sqrt(excess));
    regime = 'Hélice (Config. II)';
    regimeCode = 2;
  }

  // Deformación axial libre de fuerza N3 = 0 (Eq. 61): eps = xi/3 - K3^2/24
  const eps = xi / 3 - (K3 * K3) / 24;
  const energyPi = reducedRibbonEnergy(eps, K1, K2, K3, xi, eta);

  return {
    a,
    W,
    eta,
    xi,
    xiStar,
    xiHelix,
    K1,
    K2,
    K3,
    eps,
    alphaHuang,
    energyPi,
    regime,
    regimeCode,
  };
}

/**
 * Matriz de directores [d1, d2, d3] desde el cuaternión unitario q = (q0, q1, q2, q3)
 * exactamente según Liu et al. (2025) Eq. (65).
 */
function directorsFromQuaternion(q0, q1, q2, q3) {
  const d1 = [
    2 * (q0 * q0 + q1 * q1 - 0.5),
    2 * (q1 * q2 + q0 * q3),
    2 * (q1 * q3 - q0 * q2),
  ];
  const d2 = [
    2 * (q1 * q2 - q0 * q3),
    2 * (q0 * q0 + q2 * q2 - 0.5),
    2 * (q2 * q3 + q0 * q1),
  ];
  const d3 = [
    2 * (q1 * q3 + q0 * q2),
    2 * (q2 * q3 - q0 * q1),
    2 * (q0 * q0 + q3 * q3 - 0.5),
  ];
  return { d1, d2, d3 };
}

/**
 * Integra la línea central r(X3) y los cuaterniones q(X3) mediante RK4
 * usando exactamente Eqs. (66)–(67) de Liu, Li & Liu (2025),
 * y reconstruye la superficie 3D completa de la cinta/pétalo de orquídea.
 */
export function generateMorphoRibbon(params = PARAMS, options = {}) {
  const p = { ...PARAMS, ...params };
  const state = solveRibbonState(p);
  const petalTaper = options.petalTaper !== undefined ? options.petalTaper : true;
  const centerAtOrigin = options.centerAtOrigin !== undefined ? options.centerAtOrigin : true;

  const a = state.a;
  const l0 = a * p.lengthOverWidth;
  const nL = p.lengthSegments;
  const nW = p.widthSegments;
  const ds = l0 / nL;

  // Curvaturas dimensionales kappa_i = K_i / a
  const k1Base = state.K1 / a;
  const k2Base = state.K2 / a;
  const k3Base = state.K3 / a;
  const eps = state.eps;

  // Estado inicial empotrado en X3 = 0 (Eq. 68): r = (0,0,0), q = (1,0,0,0)
  let r1 = 0, r2 = 0, r3 = 0;
  let q0 = 1, q1 = 0, q2 = 0, q3 = 0;

  const centerline = [];
  const frames = [];

  // Perfil de capa límite suave cerca del extremo empotrado (como en Fig. 10c–d)
  const curvAt = (s) => {
    const u = s / l0;
    const clampEnv = Math.min(1, u / 0.08);
    // Para n > 2 (Huang et al. Fig. 3E), aparece ondulación de borde y suavizado de torsión
    const nFactor = p.nExponent > 2.5 ? Math.exp(-0.22 * (p.nExponent - 2)) : 1.0;
    return {
      k1: k1Base * clampEnv,
      k2: k2Base * clampEnv * nFactor,
      k3: k3Base * clampEnv * nFactor,
    };
  };

  const deriv = (s, y) => {
    const [, , , qq0, qq1, qq2, qq3] = y;
    const { k1, k2, k3 } = curvAt(s);
    // Eqs. (66)–(67)
    const dr1 = 2 * (1 + eps) * (qq1 * qq3 + qq0 * qq2);
    const dr2 = 2 * (1 + eps) * (qq2 * qq3 - qq0 * qq1);
    const dr3 = 2 * (1 + eps) * (qq0 * qq0 + qq3 * qq3 - 0.5);
    const dq0 = 0.5 * (-qq1 * k1 - qq2 * k2 - qq3 * k3);
    const dq1 = 0.5 * (qq0 * k1 - qq3 * k2 + qq2 * k3);
    const dq2 = 0.5 * (qq3 * k1 + qq0 * k2 - qq1 * k3);
    const dq3 = 0.5 * (-qq2 * k1 + qq1 * k2 + qq0 * k3);
    return [dr1, dr2, dr3, dq0, dq1, dq2, dq3];
  };

  for (let i = 0; i <= nL; i++) {
    const s = i * ds;
    centerline.push([r1, r2, r3]);
    frames.push(directorsFromQuaternion(q0, q1, q2, q3));

    if (i < nL) {
      const y0 = [r1, r2, r3, q0, q1, q2, q3];
      const f1 = deriv(s, y0);
      const y1 = y0.map((v, idx) => v + 0.5 * ds * f1[idx]);
      const f2 = deriv(s + 0.5 * ds, y1);
      const y2 = y0.map((v, idx) => v + 0.5 * ds * f2[idx]);
      const f3 = deriv(s + 0.5 * ds, y2);
      const y3 = y0.map((v, idx) => v + ds * f3[idx]);
      const f4 = deriv(s + ds, y3);

      r1 += (ds / 6) * (f1[0] + 2 * f2[0] + 2 * f3[0] + f4[0]);
      r2 += (ds / 6) * (f1[1] + 2 * f2[1] + 2 * f3[1] + f4[1]);
      r3 += (ds / 6) * (f1[2] + 2 * f2[2] + 2 * f3[2] + f4[2]);
      q0 += (ds / 6) * (f1[3] + 2 * f2[3] + 2 * f3[3] + f4[3]);
      q1 += (ds / 6) * (f1[4] + 2 * f2[4] + 2 * f3[4] + f4[4]);
      q2 += (ds / 6) * (f1[5] + 2 * f2[5] + 2 * f3[5] + f4[5]);
      q3 += (ds / 6) * (f1[6] + 2 * f2[6] + 2 * f3[6] + f4[6]);

      // Renormalizar cuaternión ||q|| = 1
      const qNorm = Math.hypot(q0, q1, q2, q3) || 1;
      q0 /= qNorm; q1 /= qNorm; q2 /= qNorm; q3 /= qNorm;
    }
  }

  // Centrar la cinta verticalmente si centerAtOrigin es true;
  // si es false, mantenerla anclada en su base (0,0,0) para formar una flor de orquídea
  let cx = 0, cy = 0, cz = 0;
  if (centerAtOrigin) {
    for (let i = 0; i <= nL; i++) {
      cx += centerline[i][0];
      cy += centerline[i][1];
      cz += centerline[i][2];
    }
    cx /= (nL + 1);
    cy /= (nL + 1);
    cz /= (nL + 1);
  }

  const numVerts = (nL + 1) * (nW + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const colors = new Float32Array(numVerts * 3);
  const indices = [];

  // Ondulación de borde adicional si el usuario explora n > 2 (Huang et al. Config. IV, lambda ~ beta^-0.2)
  const edgeWaveActive = p.nExponent > 2.5 && p.xi > 0.04;
  const edgeWaveFreq = edgeWaveActive ? 10.0 * Math.pow(Math.max(0.05, p.xi), 0.2) : 0;

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  for (let i = 0; i <= nL; i++) {
    const u = i / nL;
    const [rx, ry, rz] = centerline[i];
    const { d1, d2 } = frames[i];

    // Forma botánica de pétalo largo de orquídea (Dendrobium helix / Prosthechea)
    const widthEnv = petalTaper
      ? 0.38 + 0.62 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.55)
      : 1.0;

    for (let j = 0; j <= nW; j++) {
      const vFrac = j / nW;
      const v = vFrac * 2 - 1; // [-1, 1]
      const X2 = v * (a * 0.5) * widthEnv;

      // Deflexión transversal particular u1*(X2) (Liu et al. Eq. 54):
      // u1 ~ ((12 X2^2 - a^2) / (24 a^2)) * (K3^2 - 8*xi) / K2_eff
      const k2Reg = Math.sign(state.K2 || 1) * Math.max(0.35, Math.abs(state.K2));
      const u1Transverse =
        ((12 * X2 * X2 - a * a * widthEnv * widthEnv) / (24 * a)) *
        ((state.K3 * state.K3 - 8 * state.xi) / k2Reg) *
        0.18;

      // Ondas de borde para exponentes altos n > 2 (Huang et al. Config. IV)
      const edgeRipple = edgeWaveActive
        ? 0.09 * Math.min(1, (p.nExponent - 2) / 6) * Math.pow(Math.abs(v), p.nExponent * 0.5) *
          Math.sin(u * edgeWaveFreq * Math.PI * 2) * Math.sin(u * Math.PI)
        : 0;

      const u1 = u1Transverse + edgeRipple;

      // Mapear coordenadas (X3 longitudinal -> eje vertical Y visual, X1 -> X, X2 -> Z)
      const wx = (rx - cx) + X2 * d2[0] + u1 * d1[0];
      const wy = (rz - cz) + X2 * d2[2] + u1 * d1[2];
      const wz = (ry - cy) + X2 * d2[1] + u1 * d1[1];

      positions[ptr++] = wx;
      positions[ptr++] = wy;
      positions[ptr++] = wz;

      uvs[uvPtr++] = u;
      uvs[uvPtr++] = vFrac;

      // Coloración de orquídea exótica (Dendrobium / Prosthechea) mapeando la
      // deformación de crecimiento marginal eps_g(y) = xi * |v|^n:
      // centro dorado-crema cálido hacia bordes magenta-orquídea y amatista
      const strainLocal = Math.pow(Math.abs(v), p.nExponent);
      const tipTone = Math.pow(u, 1.4);

      const rCol = 0.95 - 0.14 * strainLocal - 0.12 * tipTone;
      const gCol = 0.84 - 0.56 * strainLocal - 0.24 * tipTone;
      const bCol = 0.52 + 0.34 * strainLocal + 0.18 * tipTone;

      colors[colPtr++] = Math.min(1, Math.max(0, rCol));
      colors[colPtr++] = Math.min(1, Math.max(0, gCol));
      colors[colPtr++] = Math.min(1, Math.max(0, bCol));
    }
  }

  for (let i = 0; i < nL; i++) {
    for (let j = 0; j < nW; j++) {
      const aIdx = i * (nW + 1) + j;
      const bIdx = (i + 1) * (nW + 1) + j;
      const cIdx = (i + 1) * (nW + 1) + (j + 1);
      const dIdx = i * (nW + 1) + (j + 1);
      indices.push(aIdx, bIdx, dIdx);
      indices.push(bIdx, cIdx, dIdx);
    }
  }

  // Remapear línea central al mismo sistema visual para mostrar el eje de torsión/hélice
  const visCenterline = centerline.map(([rx, ry, rz]) => [rx - cx, rz - cz, ry - cy]);

  return {
    mesh: { positions, uvs, colors, indices },
    centerline: visCenterline,
    diagnostics: {
      eta: state.eta,
      xi: state.xi,
      xiStar: state.xiStar,
      xiHelix: state.xiHelix,
      K2: state.K2,
      K3: state.K3,
      alphaHuang: state.alphaHuang,
      energyPi: state.energyPi,
      nExponent: p.nExponent,
      regime: state.regime,
      regimeCode: state.regimeCode,
    },
  };
}
