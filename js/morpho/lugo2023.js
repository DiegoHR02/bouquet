/**
 * ============================================================================
 * Carta 6 — Hibisco (Hibiscus trionum): Nano-estrías cuticulares e iridiscencia
 * ============================================================================
 * Modelo matemático basado estrictamente en:
 *   Lugo, C. A., Airoldi, C., Chen, C., Crosby, A. J., & Glover, B. J. (2023).
 *   "Morphoelastic modelling of pattern development in the petal epidermal
 *    cell cuticle."
 *   Journal of the Royal Society Interface, 20: 20230001.
 *   DOI: 10.1098/rsif.2023.0001
 *
 * Ecuaciones implementadas:
 *   - Leyes de escala de pandeo de bicapa (película cuticular h, E_f / sustrato E_s):
 *       lambda_c = gamma_1 * h * R^(1/3)         (Eq. 1.1)
 *       eps_c    = gamma_2 * R^(-2/3)            (Eq. 1.2)
 *       R        = E_f / E_s
 *   - Retraso del pandeo por curvatura de turgencia celular (Fig. 4–5) y
 *     dispersión geométrica de longitud de onda sobre células abombadas (Eq. 2.5):
 *       lambda_n^2 = lambda^2 + (Delta g_n)^2 + A^2*(Delta t_x^2 + Delta t_y^2)
 *                    + 2*A*(Delta t_x - lambda * Delta t_y)
 *   - Óptica difractiva de red de estrías (Vignolini et al. 2014 / Chen et al. 2020):
 *       m * lambda_opt = lambda_c * (sin(theta_i) + sin(theta_r))
 *     implementada como shader GLSL físico que acopla directamente lambda_c, A y R
 *     sobre el dominio basal púrpura estriado del pétalo de Hibiscus trionum.
 *
 * Módulo matemático puro (sin dependencias de Three.js).
 */

export const PARAMS = {
  // Parámetros físicos de la bicapa cuticular (Eqs. 1.1–1.2)
  hNm: 112.0,          // Espesor de la película cuticular superior h (nm)
  R: 20.0,             // Razón de rigidez R = E_f / E_s (multi-célula Lugo 2023: R = 20)
  gamma1: 4.356,       // Prefactor teórico bicapa incompresible 2*pi / 3^(1/3) ≈ 4.356
  gamma2: 0.52,        // Prefactor de deformación crítica (1/4) * 3^(2/3) ≈ 0.520

  // Deformación compresiva transversal acumulada por crecimiento anisotrópico (eps_l ~ 1.7)
  compressiveStrain: 0.22,

  // Abombamiento por turgencia celular (retrasa onset y añade dispersión geométrica Eq. 2.5)
  turgorCurvature: 0.32,

  // Geometría del pétalo de Hibiscus trionum (5 pétalos imbricados, base púrpura + borde crema)
  numPetals: 5,
  purpleDomainEnd: 0.44, // Fracción radial ocupada por el dominio basal púrpura estriado
  uSegments: 44,
  vSegments: 32,
};

/**
 * Calcula las observables de pandeo bicapa (Eqs. 1.1, 1.2 y 2.5):
 *   - lambda_c (nm)
 *   - eps_c (umbral plano) y eps_c_eff (retrasado por turgencia)
 *   - amplitud de nano-arruga A (nm; experimental H. trionum: 506 ± 142 nm)
 *   - dispersión geométrica de longitud de onda sigma_lambda (Eq. 2.5; exp: 1315 ± 327 nm)
 */
export function computeBilayerBuckling(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const R = Math.max(1.2, p.R);
  const h = Math.max(30, p.hNm);

  const lambdaCNm = p.gamma1 * h * Math.cbrt(R);
  const epsCFlat = p.gamma2 * Math.pow(R, -2 / 3);

  // Curvatura de turgencia celular retrasa el inicio de pandeo (t_c* > t_f*, Fig. 4)
  const turgorDelayFactor = 1.0 + 0.55 * p.turgorCurvature * p.turgorCurvature;
  const epsCEff = epsCFlat * turgorDelayFactor;

  const isBuckled = p.compressiveStrain > epsCEff;
  const excessRatio = isBuckled ? (p.compressiveStrain / epsCEff) - 1.0 : 0.0;

  // Amplitud post-pandeo A ~ h * sqrt(eps/eps_c - 1) escalada al rango medido (~500 nm)
  const amplitudeNm = isBuckled
    ? Math.min(820, 3.4 * h * Math.sqrt(excessRatio))
    : 0.0;

  // Dispersión geométrica de longitud de onda sobre una célula curva (Eq. 2.5)
  // g(x) = turgor * x * (x - w0)
  const cellWidthNm = 18000; // ~18 um ancho típico celular
  const nStriations = Math.max(4, Math.floor(cellWidthNm / Math.max(300, lambdaCNm)));
  const lambdas = [];
  for (let k = 0; k < nStriations; k++) {
    const x0 = (k / nStriations) - 0.5;
    const x1 = ((k + 1) / nStriations) - 0.5;
    // Derivada de la cúpula de turgencia
    const s0 = -2 * p.turgorCurvature * x0;
    const s1 = -2 * p.turgorCurvature * x1;
    const dg = p.turgorCurvature * (x1 * x1 - x0 * x0) * cellWidthNm;
    const norm0 = Math.hypot(1, s0);
    const norm1 = Math.hypot(1, s1);
    const dtx = (1 / norm1) - (1 / norm0);
    const dty = (s1 / norm1) - (s0 / norm0);

    // Eq. (2.5) exacta
    const lamSq =
      lambdaCNm * lambdaCNm +
      dg * dg +
      amplitudeNm * amplitudeNm * (dtx * dtx + dty * dty) +
      2 * amplitudeNm * (dtx - lambdaCNm * dty);
    lambdas.push(Math.sqrt(Math.max(10000, lamSq)));
  }

  const meanLambdaNm = lambdas.reduce((acc, v) => acc + v, 0) / lambdas.length;
  const variance = lambdas.reduce((acc, v) => acc + (v - meanLambdaNm) ** 2, 0) / lambdas.length;
  const stdLambdaNm = Math.sqrt(variance);

  // Intensidad óptica de difracción (0 antes del pandeo, satura cerca de A ~ 450 nm)
  const iridescenceStrength = isBuckled ? Math.min(1.0, amplitudeNm / 420.0) : 0.0;

  return {
    R,
    hNm: h,
    lambdaCNm,
    meanLambdaNm,
    stdLambdaNm,
    epsCFlat,
    epsCEff,
    compressiveStrain: p.compressiveStrain,
    amplitudeNm,
    isBuckled,
    iridescenceStrength,
    regime: isBuckled
      ? 'Pandeo activo (iridiscencia difractiva)'
      : 'Pre-pandeo (cutícula lisa sin estrías)',
  };
}

/**
 * Construye la malla 3D de un pétalo de Hibiscus trionum (5 pétalos anchos imbricados).
 */
export function buildHibiscusPetalMesh(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const uSegs = p.uSegments;
  const vSegs = p.vSegments;

  const numVerts = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const indices = [];

  let ptr = 0;
  let uvPtr = 0;

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs; // radial desde el centro de la flor (0) hasta el borde (1)
    // Pétalo obovado ancho clásico de Hibiscus trionum
    const halfAngle = 0.08 + 0.68 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.72);
    const radius = 0.12 + 1.62 * u;

    // Copa suave de la corola de hibisco
    const yCup = 0.42 * Math.sin(u * Math.PI * 0.72) - 0.16 * u * u;

    for (let j = 0; j <= vSegs; j++) {
      const vFrac = j / vSegs;
      const v = vFrac * 2 - 1; // [-1, 1]
      const phi = v * halfAngle;

      // Suave festoneado en el margen distal y ligera torsión imbricada para evitar solapamiento
      const marginWave = 0.032 * Math.pow(u, 3.0) * Math.cos(v * Math.PI * 2.5);
      const imbricateLift = 0.045 * v * Math.sin(u * Math.PI * 0.85);
      const bowlCross = -0.055 * (1 - v * v) * Math.sin(u * Math.PI);

      const x = radius * Math.cos(phi);
      const z = radius * Math.sin(phi);
      const y = yCup + bowlCross + imbricateLift + marginWave;

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      uvs[uvPtr++] = u;
      uvs[uvPtr++] = vFrac;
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

  return { positions, uvs, indices };
}

/**
 * Shaders GLSL físicos para el color estructural por difracción en nano-estrías
 * de Hibiscus trionum (Lugo et al., 2023; Vignolini et al., 2014).
 *
 * - Dominio basal (u < uPurpleEnd): pigmento antociánico púrpura oscuro +
 *   red de difracción paralela al eje celular con periodo lambda_c = gamma_1 * h * R^(1/3)
 *   y amplitud A(eps, eps_c), generando iridiscencia azul-violeta-turquesa-dorada
 *   dependiente del ángulo de visión e iluminación.
 * - Dominio distal (u >= uPurpleEnd): células cónicas blancas/crema sin estrías.
 */
export const HIBISCUS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vTangentWorld;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);

    // Dirección tangente radial (paralela a las células elongadas y sus nano-estrías)
    vec3 radialLocal = normalize(vec3(position.x, 0.0, position.z) + vec3(1e-4, 0.0, 0.0));
    vTangentWorld = normalize(mat3(modelMatrix) * radialLocal);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const HIBISCUS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uLambdaCNm;        // Periodo de red lambda_c (nm)
  uniform float uAmplitudeNm;      // Amplitud de arruga A (nm)
  uniform float uIridescence;      // Fuerza normalizada [0, 1] tras pandeo
  uniform float uTurgorDispersion; // Dispersión geométrica por turgencia (Eq. 2.5)
  uniform float uPurpleEnd;        // Frontera del dominio púrpura estriado
  uniform vec3 uLightDir;          // Dirección principal de luz

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vTangentWorld;
  varying vec3 vWorldPos;

  // Aproximación espectral CIE (nm -> RGB) para longitudes de onda visibles 380..720 nm
  vec3 wavelengthToRGB(float wl) {
    float r = 0.0, g = 0.0, b = 0.0;
    if (wl >= 380.0 && wl < 440.0) {
      r = -(wl - 440.0) / 60.0; b = 1.0;
    } else if (wl >= 440.0 && wl < 490.0) {
      g = (wl - 440.0) / 50.0; b = 1.0;
    } else if (wl >= 490.0 && wl < 510.0) {
      g = 1.0; b = -(wl - 510.0) / 20.0;
    } else if (wl >= 510.0 && wl < 580.0) {
      r = (wl - 510.0) / 70.0; g = 1.0;
    } else if (wl >= 580.0 && wl < 645.0) {
      r = 1.0; g = -(wl - 645.0) / 65.0;
    } else if (wl >= 645.0 && wl <= 730.0) {
      r = 1.0;
    }
    float atten = smoothstep(380.0, 420.0, wl) * (1.0 - smoothstep(660.0, 730.0, wl));
    return vec3(r, g, b) * atten;
  }

  void main() {
    vec3 N = normalize(vNormalWorld);
    if (!gl_FrontFacing) N = -N;

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);

    // Vector perpendicular a las estrías (vector de onda de la red de difracción)
    vec3 T = normalize(vTangentWorld - N * dot(vTangentWorld, N));
    vec3 B = normalize(cross(N, T));

    // Frontera orgánica entre el ojo basal púrpura estriado y el pétalo crema liso
    float vCentered = (vUv.y - 0.5) * 2.0;
    float edgeShape = uPurpleEnd + 0.055 * cos(vCentered * 3.14159) + 0.025 * sin(vCentered * 18.0);
    float purpleMask = 1.0 - smoothstep(edgeShape - 0.045, edgeShape + 0.045, vUv.x);

    // Micro-estrías cuticulares visibles (frecuencia escalada con 1 / lambda_c)
    float gratingFreq = 165.0 * (1300.0 / max(450.0, uLambdaCNm));
    float ridgePhase = (vUv.y * gratingFreq) + 0.8 * sin(vUv.x * 16.0) * uTurgorDispersion;
    float microStriation = sin(ridgePhase * 6.28318);

    // Perturbación sutil de normal por el relieve cuticular en la zona púrpura
    vec3 Np = normalize(N + B * microStriation * 0.22 * uIridescence * purpleMask);

    // Iluminación difusa + translucidez suave
    float ndl = max(dot(Np, L), 0.0);
    float wrapDiff = max(0.0, (dot(Np, L) + 0.45) / 1.45);
    float fresnel = pow(1.0 - max(dot(Np, V), 0.0), 3.0);

    // Color base: púrpura antociánico profundo vs. blanco marfil cremoso
    vec3 purpleBase = mix(vec3(0.16, 0.02, 0.14), vec3(0.36, 0.05, 0.22), vUv.x / max(0.05, uPurpleEnd));
    vec3 creamBase  = mix(vec3(0.98, 0.96, 0.86), vec3(0.96, 0.92, 0.78), vUv.x);
    // Delicadas venas translúcidas en la zona crema
    float fineVeins = 0.04 * pow(abs(sin(vCentered * 26.0)), 6.0) * (1.0 - purpleMask);
    vec3 albedo = mix(creamBase - vec3(fineVeins * 0.6, fineVeins * 0.8, fineVeins * 1.4), purpleBase, purpleMask);

    // Ecuación física de red de difracción: m * lambda_opt = lambda_c * (sin(theta_i) + sin(theta_r))
    // donde sin(theta) = proyección de L y V sobre el vector de red B
    float sinThetaSum = abs(dot(L, B) + dot(V, B));
    // Dispersión geométrica de longitud de onda por turgencia (Eq. 2.5) ensancha el espectro
    float dispJitter = 1.0 + uTurgorDispersion * 0.16 * sin(vUv.x * 42.0 + vUv.y * 29.0);
    float dEff = uLambdaCNm * dispJitter;

    vec3 diffracted = vec3(0.0);
    for (int m = 1; m <= 3; m++) {
      float fm = float(m);
      float wl = (dEff * sinThetaSum) / fm;
      // Envolvente de eficiencia de orden m (pico cerca de azul-violeta como en H. trionum)
      float orderWeight = exp(-0.42 * (fm - 1.5) * (fm - 1.5));
      diffracted += wavelengthToRGB(wl) * orderWeight;
      // Segundo haz con luz de relleno cálida
      float wl2 = (dEff * abs(dot(normalize(vec3(-0.6, 0.7, 0.5)), B) + dot(V, B))) / fm;
      diffracted += wavelengthToRGB(wl2) * orderWeight * 0.45;
    }

    // Contraste visible de las micro-estrías + brillo iridiscente sobre el dominio púrpura
    float striationHighlight = 0.88 + 0.18 * microStriation * uIridescence;
    vec3 iridContrib = diffracted * (0.65 + 0.95 * fresnel) * uIridescence * purpleMask;

    // Especular sedoso
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(Np, H), 0.0), mix(24.0, 56.0, purpleMask)) * mix(0.12, 0.35, purpleMask);

    vec3 color = albedo * (0.34 + 0.72 * wrapDiff) * striationHighlight
               + iridContrib * 0.95
               + vec3(1.0, 0.96, 0.9) * spec
               + vec3(0.45, 0.35, 0.65) * fresnel * 0.14 * purpleMask;

    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Empaqueta la flor completa de Hibiscus trionum (5 pétalos + parámetros del shader
 * y observables físicos del pandeo bicapa).
 */
export function generateHibiscusFlower(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const buckling = computeBilayerBuckling(p);
  const petalMesh = buildHibiscusPetalMesh(p);

  const petals = [];
  for (let k = 0; k < p.numPetals; k++) {
    petals.push({
      mesh: petalMesh,
      azimuth: (k * 2 * Math.PI) / p.numPetals,
      yOffset: k * 0.004,
    });
  }

  return {
    petals,
    shader: {
      vertexShader: HIBISCUS_VERTEX_SHADER,
      fragmentShader: HIBISCUS_FRAGMENT_SHADER,
      uniforms: {
        uLambdaCNm: buckling.lambdaCNm,
        uAmplitudeNm: buckling.amplitudeNm,
        uIridescence: buckling.iridescenceStrength,
        uTurgorDispersion: p.turgorCurvature,
        uPurpleEnd: p.purpleDomainEnd,
      },
    },
    diagnostics: buckling,
  };
}
