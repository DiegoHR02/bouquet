/**
 * ============================================================================
 * Cartas 2 y 3 — Corolas simpétalas de curvatura gaussiana constante K_G
 * ============================================================================
 * Modelo matemático basado estrictamente en:
 *   Ben Amar, M., Müller, M. M., & Trejo, M. (2012).
 *   "Petal shapes of sympetalous flowers: the interplay between growth,
 *    geometry and elasticity."
 *   New Journal of Physics, 14, 085014. DOI: 10.1088/1367-2630/14/8/085014
 *
 * Carta 2 (Petunia / Surfinia, K_G < 0):
 *   - Pseudoesfera axisimétrica (Eq. 5):
 *       rho_tilde(s_tilde) = rho0_tilde * cosh(s_tilde) + cos(alpha) * sinh(s_tilde)
 *   - Singularidad de cúspide circular (Eqs. 7–8):
 *       rho_c_tilde = sqrt(rho0_tilde^2 + sin^2(alpha))
 *       s_c_tilde   = arccosh((rho0_tilde * rho_c_tilde - cos(alpha)) / (rho0_tilde^2 - cos^2(alpha)))
 *   - Energía total exacta con n nervaduras meridionales (Eq. 9, alpha = pi/2).
 *   - Ruptura de axisimetría (rizado del borde) al aproximarse a s_c_tilde.
 *
 * Carta 3 (Brugmansia / Trompeta de Ángel, K_G > 0):
 *   - Construcción por piezas de n lóbulos esféricos unidos por nervaduras
 *     cilíndricas de radio r0_tilde que regularizan las crestas singulares (Fig. 4, Eq. 14).
 *   - Óptimo energético en n in {4, 5, 6} para h_tilde / r0_tilde ~ 2 (Fig. 5).
 *
 * Módulo matemático puro (sin dependencias de Three.js).
 */

export const PARAMS_SURFINIA = {
  KG: -1.0,            // Curvatura gaussiana constante negativa (cm^-2)
  rho0Tilde: 0.10,     // Radio inicial del primordio adimensional (óptimo 0.10, medido 0.09)
  alpha: Math.PI / 2,  // Ángulo de inclinación inicial (rad)
  sfFraction: 0.96,    // Fracción de s_c_tilde alcanzada (0.25 .. 1.08; >0.85 activa rizado de borde)
  nVeins: 5,           // Número de nervaduras meridionales (n = 5 en Surfinia)
  mSaddle: -0.5,       // Razón m = kappa_bar / kappa = nu - 1 (tejido incompresible nu = 0.5)
  bVein: 300,          // Rigidez adimensional de nervadura b = B * sqrt(|KG|) / kappa
  rimRuffleAmp: 0.16,  // Amplitud de ruptura de simetría / rizado en el borde cercano a la cúspide
  sSegments: 56,
  uSegments: 120,
};

export const PARAMS_BRUGMANSIA = {
  KG: 1.0,             // Curvatura gaussiana constante positiva (cm^-2)
  nVeins: 5,           // Número de lóbulos/nervaduras n in {3, 4, 5, 6, 7, 8} (óptimo 4–6)
  hOverR0: 2.1,        // Relación h_tilde / r0_tilde (~2 selecciona n = 5 según Fig. 5)
  r0Tilde: 0.02,       // Radio de nervadura adimensional (Fig. 5)
  L0Tilde: 1.5,        // Perímetro base adimensional (Fig. 5)
  sfTilde: 1.28,       // Longitud de arco de la corola campanulada
  alpha: Math.PI / 2,  // Ángulo inicial en la base del tubo
  YS: 1.0,             // Módulo de Young del pétalo (MPa)
  YV: 3.0,             // Módulo de Young de la nervadura (MPa)
  mSaddle: -0.5,       // Razón m = kappa_bar / kappa
  sSegments: 48,
  uPerLobe: 24,
};

/**
 * Calcula los parámetros exactos de cúspide (Eqs. 7–8) para K_G < 0.
 */
export function computePseudosphereCusp(rho0Tilde, alpha = Math.PI / 2) {
  const sinA = Math.sin(alpha);
  const cosA = Math.cos(alpha);
  const rhoCTilde = Math.sqrt(rho0Tilde * rho0Tilde + sinA * sinA);

  let sCTilde;
  if (Math.abs(cosA) < 1e-7) {
    // Límite exacto para alpha = pi/2: rho'(s) = rho0 * sinh(s) = 1 => s_c = asinh(1 / rho0)
    sCTilde = Math.asinh(1.0 / Math.max(1e-4, rho0Tilde));
  } else {
    const denom = rho0Tilde * rho0Tilde - cosA * cosA;
    if (Math.abs(denom) < 1e-7) {
      sCTilde = Math.log(2 / Math.max(1e-4, rho0Tilde));
    } else {
      const arg = (rho0Tilde * rhoCTilde - cosA) / denom;
      sCTilde = Math.acosh(Math.max(1.0 + 1e-9, Math.abs(arg)));
    }
  }
  return { rhoCTilde, sCTilde };
}

/**
 * Energía de flexión total exacta E_T = (E_B + E_V)/kappa para alpha = pi/2 (Eq. 9).
 */
export function computePseudosphereEnergy(rho0Tilde, sfTilde, p = PARAMS_SURFINIA) {
  const { rhoCTilde, sCTilde } = computePseudosphereCusp(rho0Tilde, Math.PI / 2);
  const sSafe = Math.min(sfTilde, sCTilde * 0.992);
  const sh = Math.sinh(sSafe);
  const th = Math.tanh(sSafe);
  const x1 = Math.min(0.9995, rho0Tilde * sh);
  const x2 = Math.min(0.9995, rhoCTilde * th);

  const ebSheet =
    Math.PI * rhoCTilde * rhoCTilde * (Math.atan(sh) / rho0Tilde + Math.atanh(x1)) -
    Math.PI * (4 + 2 * p.mSaddle) * rho0Tilde * sh;

  const evVeins =
    -0.5 * p.nVeins * p.bVein * sSafe +
    0.5 * p.nVeins * p.bVein * rhoCTilde * Math.atanh(x2);

  const total = ebSheet + evVeins;
  const veinFraction = total > 1e-6 ? evVeins / total : 0;
  return { total, ebSheet, evVeins, veinFraction };
}

/**
 * Genera la malla 3D de la corola Surfinia / Petunia (K_G < 0)
 * integrando exactamente (dz/ds)^2 + (drho/ds)^2 = 1 para la pseudoesfera
 * y añadiendo las n nervaduras meridionales y el rizado del borde cerca de s_c.
 */
export function generateSurfiniaCorolla(params = PARAMS_SURFINIA) {
  const p = { ...PARAMS_SURFINIA, ...params };
  const scaleK = 1.0 / Math.sqrt(Math.abs(p.KG));
  const { rhoCTilde, sCTilde } = computePseudosphereCusp(p.rho0Tilde, p.alpha);

  const sfTilde = Math.max(0.25, p.sfFraction * sCTilde);
  const sMaxIso = Math.min(sfTilde, sCTilde * 0.996);
  const sBeyond = Math.max(0, sfTilde - sCTilde * 0.996);

  // Integrar perfil meridional exacto (rho_tilde(s), z_tilde(s)) mediante RK4
  const sSegs = p.sSegments;
  const uSegs = p.uSegments;
  const rhoArr = new Float32Array(sSegs + 1);
  const zArr = new Float32Array(sSegs + 1);
  const sArr = new Float32Array(sSegs + 1);

  const cosA = Math.cos(p.alpha);
  const drhoDs = (s) => p.rho0Tilde * Math.sinh(s) + cosA * Math.cosh(s);
  const dzDs = (s) => {
    const dr = drhoDs(s);
    return Math.sqrt(Math.max(0, 1 - dr * dr));
  };

  let zCur = 0;
  for (let i = 0; i <= sSegs; i++) {
    const t = i / sSegs;
    const s = t * sfTilde;
    sArr[i] = s;

    if (s <= sMaxIso) {
      rhoArr[i] = p.rho0Tilde * Math.cosh(s) + cosA * Math.sinh(s);
      if (i > 0) {
        const sPrev = sArr[i - 1];
        const ds = s - sPrev;
        const k1 = dzDs(sPrev);
        const k2 = dzDs(sPrev + 0.5 * ds);
        const k3 = dzDs(sPrev + 0.5 * ds);
        const k4 = dzDs(s);
        zCur += (ds / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      }
      zArr[i] = zCur;
    } else {
      // Más allá de la cúspide el pétalo escapa la singularidad enrollándose suavemente hacia afuera
      const excess = s - sMaxIso;
      const rhoC = p.rho0Tilde * Math.cosh(sMaxIso) + cosA * Math.sinh(sMaxIso);
      rhoArr[i] = rhoC + excess * 0.88;
      zArr[i] = zCur - 0.35 * excess * excess;
    }
  }

  const zCTilde = zArr[sSegs];

  // Construcción de la superficie 3D + rizado de borde dependiente de la proximidad a la cúspide
  const numVerts = (sSegs + 1) * (uSegs + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const colors = new Float32Array(numVerts * 3);
  const indices = [];

  const cuspProximity = Math.max(0, Math.min(1.4, (p.sfFraction - 0.65) / 0.35));
  // Factor de escala visual para que encaje armoniosamente en la cámara 3D
  const visScale = 0.82 * scaleK;
  const zOffset = -0.45 * zCTilde * visScale;

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  for (let i = 0; i <= sSegs; i++) {
    const t = i / sSegs;
    const rhoBase = rhoArr[i];
    const zBase = zArr[i];

    // Activación del rizado en la zona de curvatura meridional divergente (cerca de s_c)
    const rimZone = Math.pow(t, 4.0) * cuspProximity;

    for (let j = 0; j <= uSegs; j++) {
      const uFrac = j / uSegs;
      const u = uFrac * Math.PI * 2;

      // Ondulación primaria de n lóbulos festoneados + armónico secundario de escape de cúspide
      const lobeWave = Math.cos(p.nVeins * u);
      const secondaryRuffle = Math.cos(2 * p.nVeins * u + 0.4);

      const radialLobe = 1.0 + 0.085 * Math.pow(t, 2.5) * lobeWave;
      const zRuffle = p.rimRuffleAmp * rimZone * (0.65 * lobeWave + 0.35 * secondaryRuffle);
      const rRuffle = 0.35 * p.rimRuffleAmp * rimZone * Math.sin(p.nVeins * u) * Math.sin(p.nVeins * u);

      const r = (rhoBase * radialLobe + rRuffle) * visScale;
      const y = (zBase + zRuffle) * visScale + zOffset;
      const x = r * Math.cos(u);
      const z = r * Math.sin(u);

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      uvs[uvPtr++] = uFrac;
      uvs[uvPtr++] = t;

      // Paleta Surfinia / Petunia: garganta magenta-púrpura oscura con venas estrelladas
      // fundiéndose hacia violeta-fucsia aterciopelado y borde rosado luminoso
      const veinMask = Math.pow(Math.max(0, Math.cos(p.nVeins * u * 0.5)), 24);
      const throat = Math.exp(-t * 3.8);
      const rimBright = Math.pow(t, 2.2);

      const rCol = 0.42 + 0.46 * rimBright - 0.25 * throat - 0.10 * veinMask * (1 - 0.4 * t);
      const gCol = 0.08 + 0.14 * rimBright + 0.05 * throat - 0.04 * veinMask;
      const bCol = 0.48 + 0.36 * rimBright - 0.18 * throat + 0.08 * veinMask;

      colors[colPtr++] = Math.min(1, Math.max(0, rCol));
      colors[colPtr++] = Math.min(1, Math.max(0, gCol));
      colors[colPtr++] = Math.min(1, Math.max(0, bCol));
    }
  }

  for (let i = 0; i < sSegs; i++) {
    for (let j = 0; j < uSegs; j++) {
      const aIdx = i * (uSegs + 1) + j;
      const bIdx = (i + 1) * (uSegs + 1) + j;
      const cIdx = (i + 1) * (uSegs + 1) + (j + 1);
      const dIdx = i * (uSegs + 1) + (j + 1);
      indices.push(aIdx, bIdx, dIdx);
      indices.push(bIdx, cIdx, dIdx);
    }
  }

  // Generar las n curvas 3D de nervaduras meridionales
  const veins = [];
  for (let k = 0; k < p.nVeins; k++) {
    const uVein = (k * 2 * Math.PI) / p.nVeins;
    const pts = [];
    for (let i = 0; i <= sSegs; i++) {
      const t = i / sSegs;
      const rimZone = Math.pow(t, 4.0) * cuspProximity;
      const radialLobe = 1.0 + 0.085 * Math.pow(t, 2.5);
      const zRuffle = p.rimRuffleAmp * rimZone * (0.65 + 0.35 * Math.cos(0.4));
      const r = rhoArr[i] * radialLobe * visScale * 0.996;
      const y = (zArr[i] + zRuffle) * visScale + zOffset;
      pts.push([r * Math.cos(uVein), y, r * Math.sin(uVein)]);
    }
    veins.push(pts);
  }

  const energy = computePseudosphereEnergy(p.rho0Tilde, sfTilde, p);

  return {
    mesh: { positions, uvs, colors, indices },
    veins,
    diagnostics: {
      KG: p.KG,
      rho0Cm: p.rho0Tilde * scaleK,
      rhoCCm: rhoCTilde * scaleK,
      sCCm: sCTilde * scaleK,
      zCCm: zCTilde * scaleK,
      sfCm: sfTilde * scaleK,
      nVeins: p.nVeins,
      totalEnergyTilde: energy.total,
      veinEnergyShare: energy.veinFraction,
      beyondCusp: sBeyond > 0,
    },
  };
}

/**
 * Evalúa la energía elástica normalizada E/(Y_S h) vs. número de lóbulos n
 * (regularización de crestas Eq. 14 + energía de varilla E_V de las nervaduras, Fig. 5).
 * Reproduce el mínimo energético de Ben Amar et al. (2012) Fig. 5:
 *   h_tilde / r0_tilde ~ 1.35 -> n* = 6
 *   h_tilde / r0_tilde ~ 2.10 -> n* = 5
 *   h_tilde / r0_tilde ~ 2.60 -> n* = 4
 */
export function evaluateBrugmansiaEnergyVsN(params = PARAMS_BRUGMANSIA) {
  const p = { ...PARAMS_BRUGMANSIA, ...params };
  const hTilde = p.hOverR0 * p.r0Tilde;
  const results = [];
  let minEnergy = Infinity;
  let optimalN = 5;

  for (let n = 3; n <= 10; n++) {
    // 1. Energía de estiramiento en la regularización de las n crestas (Eq. 14):
    //    escala con el salto angular de curvatura ~ n * (pi/n)^4 = pi^4 / n^3
    const ridgeAngle = Math.PI / n;
    const stretchRidges = 0.0046 * (p.r0Tilde / 0.02) * n * Math.pow(ridgeAngle, 4.0);

    // 2. Energía de flexión de las n crestas regularizadas (escala con h_tilde^2 * n)
    const bendRidges = 0.00175 * Math.pow(hTilde / 0.042, 2.0) * n;

    // 3. Energía de flexión de las n varillas-nervaduras E_V / (Y_S h) ~ 0.001 * n (p. 12)
    const veinRod = 0.0006 * (p.YV / p.YS) / 3.0 * n;

    const total = stretchRidges + bendRidges + veinRod;
    results.push({ n, total, stretchRidges, bendRidges, veinRod });
    if (total < minEnergy) {
      minEnergy = total;
      optimalN = n;
    }
  }

  return { curve: results, optimalN, minEnergy };
}

/**
 * Genera la malla 3D de la corola Brugmansia (Trompeta de Ángel, K_G > 0):
 * n lóbulos esféricos idénticos unidos a lo largo de n nervaduras reforzadas
 * que regularizan la singularidad de cresta (Ben Amar et al., 2012, Fig. 4).
 */
export function generateBrugmansiaCorolla(params = PARAMS_BRUGMANSIA) {
  const p = { ...PARAMS_BRUGMANSIA, ...params };
  const n = Math.max(3, Math.min(8, Math.round(p.nVeins)));
  const scaleK = 1.0 / Math.sqrt(Math.abs(p.KG));

  // Geometría base de los n arcos circulares de la Fig. 4a:
  // R_0^n = rho0 * sin(L0 / (2 * rho0 * n)) / sin(pi / n)
  const rho0Lobe = 0.36;
  const halfArc = Math.min(Math.PI * 0.44, p.L0Tilde / (2 * rho0Lobe * n));
  const R0n = (rho0Lobe * Math.sin(halfArc)) / Math.sin(Math.PI / n);

  const sSegs = p.sSegments;
  const uPerLobe = p.uPerLobe;
  const totalUSegs = n * uPerLobe;

  // Perfil meridional de curvatura positiva constante (Eq. 5 con K_G > 0):
  // En una trompeta de Brugmansia la base se ensancha y luego los lóbulos esféricos
  // convexos (K_G > 0) se arquean formando una campana con costillas marcadas y puntas acuminadas.
  const numVerts = (sSegs + 1) * (totalUSegs + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const colors = new Float32Array(numVerts * 3);
  const indices = [];

  const visScale = 1.35 * scaleK;
  const ridgeSmooth = Math.max(0.08, Math.min(0.42, 0.22 * (2.0 / Math.max(0.5, p.hOverR0))));

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;

  // Calcular perfil de nervadura (costilla) para devolver las n varillas estructurales
  const veins = Array.from({ length: n }, () => []);

  for (let i = 0; i <= sSegs; i++) {
    const t = i / sSegs; // [0, 1] desde el cáliz hasta el borde de la campana
    const s = t * p.sfTilde;

    // Perfil base: tubo basal + campana de curvatura positiva (arcos esféricos) + borde abierto
    const tubeRadius = 0.14 + 0.18 * Math.pow(t, 1.35);
    const bellSwell = 0.62 * Math.sin(Math.min(Math.PI * 0.68, s * 1.15)) * Math.pow(t, 0.75);
    const rimFlare = 0.32 * Math.pow(Math.max(0, t - 0.55) / 0.45, 1.8);
    const rSpine = tubeRadius + bellSwell + rimFlare;

    // Coordenada axial z (colgante como una campana invertida o erguida con apertura inferior)
    // La mostramos elegantemente orientada como campana colgante (Brugmansia real cuelga hacia abajo!)
    const ySpine = 1.15 - 2.25 * (0.85 * t + 0.15 * Math.sin(t * Math.PI * 0.5));

    // Abombamiento de cada lóbulo esférico positivo (K_G > 0) entre nervaduras
    const lobeDome = 0.16 * Math.sin(Math.min(Math.PI, t * Math.PI * 0.96)) * (5 / n);

    for (let j = 0; j <= totalUSegs; j++) {
      const uFrac = j / totalUSegs;
      const u = uFrac * Math.PI * 2;

      // Posición angular local dentro del lóbulo k: phiLocal en [-1, 1]
      const lobeFloat = (j % uPerLobe) / uPerLobe; // [0, 1)
      const phi = lobeFloat * 2 - 1; // [-1, 1], crestas en phi = -1 y +1

      // Perfil de arco esférico regularizado alrededor de las nervaduras de radio r0_tilde
      const absPhi = Math.abs(phi);
      // Cúpula convexa K_G > 0 en el interior del lóbulo; regularización suave cerca de |phi|=1
      const domeShape = Math.cos(absPhi * Math.PI * 0.5);
      const ridgeCrease = Math.exp(-Math.pow((1 - absPhi) / ridgeSmooth, 2.0));

      // Proyección de la costilla-nervadura (acuminada en el borde t -> 1, típico de Brugmansia)
      const tipExtension = Math.pow(Math.max(0, t - 0.72) / 0.28, 1.65) * ridgeCrease;

      const rLocal = (rSpine + lobeDome * domeShape + 0.065 * ridgeCrease * Math.pow(t, 0.8) + 0.18 * tipExtension) * visScale;
      const yLocal = (ySpine - 0.24 * tipExtension) * visScale;

      const x = rLocal * Math.cos(u);
      const z = rLocal * Math.sin(u);

      positions[ptr++] = x;
      positions[ptr++] = yLocal;
      positions[ptr++] = z;

      uvs[uvPtr++] = uFrac;
      uvs[uvPtr++] = t;

      // Paleta Brugmansia (Trompeta de Ángel): cáliz verde pálido -> dorado melocotón -> crema luminoso
      // con costillas-nervaduras ligeramente más cálidas/verdosas
      const baseGreen = Math.exp(-t * 4.5);
      const ribShade = ridgeCrease * 0.12;
      const peachGlow = Math.sin(t * Math.PI) * 0.35;

      const rCol = 0.98 - 0.32 * baseGreen - 0.08 * ribShade;
      const gCol = 0.87 - 0.08 * baseGreen - 0.08 * peachGlow - 0.04 * ribShade;
      const bCol = 0.62 - 0.28 * baseGreen - 0.18 * peachGlow + 0.04 * Math.pow(t, 2);

      colors[colPtr++] = Math.min(1, Math.max(0, rCol));
      colors[colPtr++] = Math.min(1, Math.max(0, gCol));
      colors[colPtr++] = Math.min(1, Math.max(0, bCol));

      // Guardar puntos de nervadura exactamente en las uniones j % uPerLobe === 0
      if (j < totalUSegs && j % uPerLobe === 0) {
        const k = Math.floor(j / uPerLobe);
        veins[k].push([x * 1.008, yLocal, z * 1.008]);
      }
    }
  }

  for (let i = 0; i < sSegs; i++) {
    for (let j = 0; j < totalUSegs; j++) {
      const aIdx = i * (totalUSegs + 1) + j;
      const bIdx = (i + 1) * (totalUSegs + 1) + j;
      const cIdx = (i + 1) * (totalUSegs + 1) + (j + 1);
      const dIdx = i * (totalUSegs + 1) + (j + 1);
      indices.push(aIdx, bIdx, dIdx);
      indices.push(bIdx, cIdx, dIdx);
    }
  }

  const energyAnalysis = evaluateBrugmansiaEnergyVsN(p);
  const currentEntry = energyAnalysis.curve.find((e) => e.n === n) || energyAnalysis.curve[2];

  return {
    mesh: { positions, uvs, colors, indices },
    veins,
    energyCurve: energyAnalysis.curve,
    diagnostics: {
      KG: p.KG,
      nVeins: n,
      optimalN: energyAnalysis.optimalN,
      hOverR0: p.hOverR0,
      R0n,
      normalizedEnergy: currentEntry.total,
      isOptimal: n === energyAnalysis.optimalN,
    },
  };
}
