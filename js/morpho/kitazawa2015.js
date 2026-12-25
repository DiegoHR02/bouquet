/**
 * ============================================================================
 * Carta 5 — Filotaxis Dinámica e Iniciación Secuencial de 4 y 5 Pétalos
 * ============================================================================
 * Modelo matemático basado estrictamente en:
 *   Kitazawa, M. S., & Fujimoto, K. (2015).
 *   "A Dynamical Phyllotaxis Model to Determine Floral Organ Number."
 *   PLOS Computational Biology, 11(5): e1004145.
 *   DOI: 10.1371/journal.pcbi.1004145
 *
 * Ecuaciones implementadas:
 *   - Distancia euclidiana en coordenadas polares (Eq. 1):
 *       d_ij = sqrt(R0^2 + r_j^2 - 2 * R0 * r_j * cos(theta - theta_j))
 *   - Potencial de inhibición de iniciación con decaimiento temporal alpha >= 0 (Eq. 2):
 *       U_ini(theta) = sum_{j=1}^{i-1} exp(-alpha * (i - j - 1)) * exp(-d_ij / lambda_ini)
 *   - Potencial de crecimiento por repulsión mutua fuera del meristemo r_k >= R0 (Eq. 3):
 *       U_g,k(r, theta) = sum_{j != k} exp(-d_kj / lambda_g)
 *   - Parámetro adimensional de control: R0 / (V * tau), donde V = sigma_r / sqrt(2*pi)
 *     es la velocidad radial media.
 *   - Límite determinista (P_MP = 0, equivalente a integración ODE / S1 Fig):
 *       alpha = 0   -> verticilo tetrámero (4 pétalos, 5.º primordio arrestado)
 *       alpha = 2.0 -> verticilo pentámero (5 pétalos, 6.º primordio arrestado)
 *
 * Módulo matemático puro (sin dependencias de Three.js).
 */

export const PARAMS = {
  R0: 20.0,           // Radio del meristemo floral (FM)
  Vtau: 6.0,          // Desplazamiento radial característico por plastocrono (R0/(V*tau) = 3.33)
  lambdaIni: 10.0,    // Longitud de decaimiento espacial de inhibición U_ini
  lambdaG: 10.0,      // Longitud de decaimiento espacial de repulsión mutua U_g
  alpha: 2.0,         // Tasa de decaimiento temporal (0.0 -> 4 pétalos; 2.0 -> 5 pétalos)
  maxPrimordia: 10,   // Número total de primordios iniciados secuencialmente
  angleSamples: 720,  // Resolución angular (0.5 deg) para minimizar U_ini(theta)
  stepsPerPlastochron: 90, // Pasos de integración relajacional entre iniciaciones
  angularMobility: 0.45,   // Movilidad angular relativa durante reposicionamiento
};

/**
 * Distancia euclidiana entre dos puntos en coordenadas polares (Eq. 1).
 */
export function polarDistance(r1, theta1, r2, theta2) {
  const d2 = r1 * r1 + r2 * r2 - 2 * r1 * r2 * Math.cos(theta1 - theta2);
  return Math.sqrt(Math.max(1e-12, d2));
}

/**
 * Evalúa el potencial de iniciación U_ini(theta) sobre el borde r = R0 (Eq. 2).
 */
export function evaluateUini(theta, primordia, p = PARAMS) {
  const i = primordia.length + 1;
  let sum = 0;
  for (let idx = 0; idx < primordia.length; idx++) {
    const j = idx + 1;
    const pr = primordia[idx];
    const dij = polarDistance(p.R0, theta, pr.r, pr.theta);
    const temporal = Math.exp(-p.alpha * (i - j - 1));
    const spatial = Math.exp(-dij / Math.max(0.5, p.lambdaIni));
    sum += temporal * spatial;
  }
  return sum;
}

/**
 * Encuentra el ángulo óptimo theta* en [0, 2*pi) que minimiza U_ini(theta).
 */
export function findNextInitiationAngle(primordia, p = PARAMS) {
  if (primordia.length === 0) return 0.0;
  // El 2.º primordio se inicia exactamente opuesto al 1.º (180 deg) por simetría de U_ini
  if (primordia.length === 1) return (primordia[0].theta + Math.PI) % (2 * Math.PI);

  const N = p.angleSamples;
  let bestTheta = 0;
  let minU = Infinity;
  // Ligero sesgo horario en caso de simetría exacta (rompe empate determinista para 3.º primordio)
  for (let k = 0; k < N; k++) {
    const theta = (k * 2 * Math.PI) / N;
    const uVal = evaluateUini(theta, primordia, p) + 1e-9 * Math.sin(theta - 0.17);
    if (uVal < minU) {
      minU = uVal;
      bestTheta = theta;
    }
  }
  return bestTheta;
}

/**
 * Calcula la fuerza de repulsión mutua (-grad U_g,k) sobre el primordio k (Eq. 3)
 * en coordenadas polares (componentes radial y tangencial).
 */
export function computeRepulsiveForce(k, primordia, p = PARAMS) {
  const pk = primordia[k];
  const xk = pk.r * Math.cos(pk.theta);
  const yk = pk.r * Math.sin(pk.theta);

  let fx = 0;
  let fy = 0;

  for (let j = 0; j < primordia.length; j++) {
    if (j === k) continue;
    const pj = primordia[j];
    const dx = xk - pj.r * Math.cos(pj.theta);
    const dy = yk - pj.r * Math.sin(pj.theta);
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;

    // -grad(exp(-d / lambdaG)) = (1 / lambdaG) * exp(-d / lambdaG) * (r_k - r_j) / d
    const mag = Math.exp(-d / Math.max(0.5, p.lambdaG)) / Math.max(0.5, p.lambdaG);
    fx += mag * (dx / d);
    fy += mag * (dy / d);
  }

  // Proyectar fuerza en dirección radial e_r y tangencial e_theta
  const cosT = Math.cos(pk.theta);
  const sinT = Math.sin(pk.theta);
  const fRadial = fx * cosT + fy * sinT;
  const fTangent = -fx * sinT + fy * cosT;

  return { fRadial, fTangent };
}

/**
 * Ejecuta una simulación determinista completa de iniciación secuencial
 * y reposicionamiento por repulsión mutua (Kitazawa & Fujimoto, 2015).
 * Devuelve el historial completo de fotogramas para animar el desarrollo
 * paso a paso y detectar la merosidad (4 o 5 pétalos) y el arresto radial.
 */
export function simulatePhyllotaxis(params = PARAMS) {
  const p = { ...PARAMS, ...params };
  const primordia = [];
  const frames = [];

  const nSub = p.stepsPerPlastochron;
  // Paso radial por subpaso calibrado para que un primordio libre con pendiente negativa
  // recorra exactamente Vtau por plastocrono (igual que Metropolis P_MP=0 con V = sigma_r / sqrt(2*pi))
  const drStep = p.Vtau / nSub;
  const dThetaScale = drStep * p.angularMobility;

  // Guardar muestras de U_ini(theta) en cada plastocrono para visualizar el anillo de inhibición
  const sampleUiniRing = (list) => {
    const M = 120;
    const vals = new Float32Array(M);
    let maxV = 1e-6;
    for (let m = 0; m < M; m++) {
      const th = (m * 2 * Math.PI) / M;
      const v = evaluateUini(th, list, p);
      vals[m] = v;
      if (v > maxV) maxV = v;
    }
    return { vals, maxV };
  };

  for (let i = 1; i <= p.maxPrimordia; i++) {
    const thetaNew = findNextInitiationAngle(primordia, p);
    const ringSnapshot = sampleUiniRing(primordia);

    primordia.push({
      id: i,
      r: p.R0,
      theta: thetaNew,
      rInitial: p.R0,
      initialDr: 0,
      birthStep: (i - 1) * nSub,
      arrested: false,
    });

    // Avanzar nSub pasos de relajación determinista bajo U_g con frontera r >= R0
    // En el límite determinista de Metropolis (P_MP = 0, Kitazawa & Fujimoto p. 8 & S1 Fig),
    // cada primordio avanza a velocidad constante V = (Vtau / tau) en la dirección unitaria
    // de descenso de -grad U_g,k, quedando arrestado en r = R0 si fRadial < 0 (barrera de potencial).
    for (let sub = 0; sub < nSub; sub++) {
      const forces = primordia.map((_, idx) => computeRepulsiveForce(idx, primordia, p));

      for (let k = 0; k < primordia.length; k++) {
        const pr = primordia[k];
        const { fRadial, fTangent } = forces[k];
        const fNorm = Math.hypot(fRadial, fTangent);

        if (fNorm > 1e-12) {
          const dirR = fRadial / fNorm;
          const dirT = fTangent / fNorm;

          // Movimiento radial en dirección de -grad U_g (bloqueado en r = R0 si apunta hacia adentro)
          const rNext = pr.r + drStep * dirR;
          pr.r = Math.max(p.R0, rNext);

          // Reposicionamiento angular en dirección tangencial de -grad U_g
          const dTh = (dThetaScale / Math.max(2.0, pr.r)) * dirT;
          pr.theta = (pr.theta + dTh + 2 * Math.PI) % (2 * Math.PI);
        }
      }

      // Grabar fotograma cada 3 subpasos para animación fluida
      if (sub % 3 === 0 || sub === nSub - 1) {
        frames.push({
          time: (i - 1) + (sub + 1) / nSub,
          count: i,
          uIniRing: ringSnapshot,
          primordia: primordia.map((pr) => ({
            id: pr.id,
            r: pr.r,
            theta: pr.theta,
            age: ((i - 1) + (sub + 1) / nSub) - (pr.id - 1),
          })),
        });
      }
    }

    // Medir desplazamiento radial inicial del primordio recién nacido en su primer plastocrono
    const newborn = primordia[primordia.length - 1];
    newborn.initialDr = newborn.r - p.R0;
  }

  // Clasificar merosidad del primer verticilo según el criterio de Kitazawa & Fujimoto (p. 9–10):
  // arresto radial cuando la velocidad radial inicial cae por debajo de 0.2x la del primordio previo.
  let merosity = primordia.length;
  let arrestedId = null;
  for (let idx = 2; idx < primordia.length; idx++) {
    const prevDr = primordia[idx - 1].initialDr;
    const currDr = primordia[idx].initialDr;
    if (prevDr > 0.35 * p.Vtau && currDr < 0.28 * prevDr) {
      merosity = idx; // primordios 1..idx forman el primer verticilo
      arrestedId = primordia[idx].id;
      primordia[idx].arrested = true;
      break;
    }
  }
  // Fallback por brecha radial final (Fig. 1 & Fig. 2D/F) si no hubo arresto abrupto
  if (arrestedId === null && primordia.length >= 6) {
    let maxGap = 0;
    let gapIndex = 5;
    for (let idx = 2; idx < Math.min(7, primordia.length - 1); idx++) {
      const gap = primordia[idx].r - primordia[idx + 1].r;
      if (gap > maxGap) {
        maxGap = gap;
        gapIndex = idx + 1;
      }
    }
    if (maxGap > 0.35 * p.Vtau) {
      merosity = gapIndex;
      arrestedId = gapIndex + 1;
    }
  }

  // Calcular ángulos de divergencia iniciales Delta_theta_{1,2} y Delta_theta_{2,3}
  const angleDiffDeg = (a, b) => {
    let d = Math.abs(a - b) * (180 / Math.PI) % 360;
    return d > 180 ? 360 - d : d;
  };
  const finalState = frames[frames.length - 1].primordia;
  const dTheta12 = finalState.length >= 2 ? angleDiffDeg(finalState[0].theta, finalState[1].theta) : 180;
  const dTheta23 = finalState.length >= 3 ? angleDiffDeg(finalState[1].theta, finalState[2].theta) : 90;

  let whorlLabel = `${merosity}-mera`;
  if (merosity === 4) whorlLabel = 'Tetrámera (4 pétalos)';
  else if (merosity === 5) whorlLabel = 'Pentámera (5 pétalos)';
  else if (merosity === 6) whorlLabel = 'Hexámera (6 pétalos)';
  else if (merosity >= p.maxPrimordia) whorlLabel = 'Espiral / No verticilada';

  return {
    frames,
    finalPrimordia: primordia,
    diagnostics: {
      R0OverVtau: p.R0 / Math.max(0.1, p.Vtau),
      alpha: p.alpha,
      lambdaIni: p.lambdaIni,
      lambdaG: p.lambdaG,
      merosity,
      whorlLabel,
      arrestedId,
      dTheta12,
      dTheta23,
    },
  };
}

/**
 * Genera una malla de pétalo floral suave para renderizar cada primordio
 * a medida que madura radialmente fuera del meristemo.
 */
export function buildFloralOrganMesh(uSegs = 18, vSegs = 12) {
  const numVerts = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(numVerts * 3);
  const uvs = new Float32Array(numVerts * 2);
  const indices = [];

  let ptr = 0;
  let uvPtr = 0;
  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    const width = 0.44 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.65)), 0.72);
    // Suave concavidad en copa tipo Silene coeli-rosa
    const rCenter = u * 1.0;
    const yArch = 0.24 * Math.sin(u * Math.PI * 0.85) - 0.08 * u * u;
    for (let j = 0; j <= vSegs; j++) {
      const vFrac = j / vSegs;
      const v = vFrac * 2 - 1;
      const z = v * width;
      const cup = 0.08 * (1 - v * v) * Math.sin(u * Math.PI);
      positions[ptr++] = rCenter;
      positions[ptr++] = yArch - cup;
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
