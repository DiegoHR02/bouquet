/**
 * ============================================================================
 * bouquet.js — Ramo 3D Interactivo de Morfoelasticidad (Minimalista)
 * ============================================================================
 * Ensambla 15 flores a partir de los 6 módulos matemáticos puros en js/morpho/:
 *   - 2 Lirios (liang2011) en la corona central
 *   - 2 Girasoles (vogel1979, Helianthus annuus) con ~380 flósculos en InstancedMesh
 *     y 34 lígulas de Fibonacci en dos anillos alternados
 *   - 3 Surfinias (benamar2012, K_G < 0) y 2 Hibiscos iridiscentes (lugo2023)
 *     dando volumen al cuerpo del ramo
 *   - 2 Brugmansias (benamar2012, K_G > 0) colgando sus campanas en los costados
 *   - 2 Orquídeas (huang_liu, centerAtOrigin: false) y 2 Estrellas de 5 pétalos
 *     (kitazawa2015, alpha = 2.0) en el contorno
 *
 * Optimizado para celular y laptop:
 *   - Geometrías y materiales compartidos entre instancias (y InstancedMesh para
 *     los 380 flósculos, 34 lígulas y 21 brácteas de cada girasol).
 *   - Cero dispose() y cero recreación de geometría por fotograma.
 *   - Animación ligera: rotación suave del ramo, respiración/mecida sutil en los
 *     tallos y flores, uniforms GPU en los hibiscos y polvo dorado flotando.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import * as liang2011 from './morpho/liang2011.js';
import * as benamar2012 from './morpho/benamar2012.js';
import * as huangLiu from './morpho/huang_liu.js';
import * as kitazawa2015 from './morpho/kitazawa2015.js';
import * as lugo2023 from './morpho/lugo2023.js';
import * as vogel1979 from './morpho/vogel1979.js';

/**
 * Convierte malla pura { positions, uvs, colors?, indices } en BufferGeometry.
 */
function toBufferGeometry(data) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data.positions), 3));
  if (data.uvs) {
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data.uvs), 2));
  }
  if (data.colors) {
    geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(data.colors), 3));
  }
  if (data.indices) {
    geom.setIndex(data.indices);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Textura circular suave para partículas de polvo dorado.
 */
function createGlowTexture() {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 244, 214, 1)');
  grad.addColorStop(0.4, 'rgba(248, 212, 130, 0.55)');
  grad.addColorStop(1.0, 'rgba(244, 194, 96, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Geometría compartida de una hoja de follaje botánica curvada suavemente.
 */
function createLeafGeometry() {
  const uSegs = 14;
  const vSegs = 8;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    const width = 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.8);
    const length = u * 1.15;
    const archY = 0.22 * Math.sin(u * Math.PI * 0.85) - 0.18 * u * u;

    for (let j = 0; j <= vSegs; j++) {
      const v = (j / vSegs) * 2 - 1;
      const x = v * width;
      const fold = 0.045 * Math.abs(v) * Math.sin(u * Math.PI);
      positions.push(x, archY + fold, length);

      // Verde eucalipto / olivo cálido con nervio central más luminoso
      const vein = Math.exp(-v * v * 18);
      const tip = Math.pow(u, 1.5);
      colors.push(
        0.11 + 0.09 * vein + 0.06 * tip,
        0.31 + 0.14 * vein + 0.07 * tip,
        0.16 + 0.05 * vein + 0.03 * tip
      );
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

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Construye los recursos compartidos de los 6 modelos florales UNA sola vez.
 */
function createSharedFloralAssets(isMobile) {
  // --- 1. Lirio (liang2011) ---
  const lilyRes = liang2011.generateLilyFlower({
    ...liang2011.PARAMS,
    betaG: 2.05,
    kappaX0Bar: 0.52,
    kappaY0Bar: 1.0,
    rippleScale: 0.085,
    uSegments: isMobile ? 28 : 36,
    vSegments: isMobile ? 14 : 18,
  });
  const lilyInnerGeom = toBufferGeometry(lilyRes.tepals[0].mesh);
  const lilyOuterGeom = toBufferGeometry(lilyRes.tepals[3].mesh);
  const lilyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const lilyPistilMat = new THREE.MeshStandardMaterial({ color: 0x9ccf68, roughness: 0.55 });
  const lilyAntherMat = new THREE.MeshStandardMaterial({ color: 0xc96b1f, roughness: 0.62 });
  const lilyPistilGeom = new THREE.CylinderGeometry(0.03, 0.046, 1.32, 8);
  const lilyStigmaGeom = new THREE.SphereGeometry(0.064, 8, 8);
  const lilyFilamentGeom = new THREE.CylinderGeometry(0.011, 0.014, 1.12, 6);
  lilyFilamentGeom.translate(0, 0.56, 0);
  const lilyAntherGeom = new THREE.CapsuleGeometry(0.034, 0.12, 4, 6);

  // --- 2. Surfinia (benamar2012, K_G < 0) ---
  const surfRes = benamar2012.generateSurfiniaCorolla({
    ...benamar2012.PARAMS_SURFINIA,
    sfFraction: 0.98,
    rimRuffleAmp: 0.18,
    sSegments: isMobile ? 32 : 42,
    uSegments: isMobile ? 64 : 88,
  });
  const surfBaseY = surfRes.veins[0][0][1];
  const surfGeom = toBufferGeometry(surfRes.mesh);
  surfGeom.translate(0, -surfBaseY, 0);
  const surfMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const surfVeinMat = new THREE.LineBasicMaterial({ color: 0x3b0b45, transparent: true, opacity: 0.8 });
  const surfVeinGeoms = surfRes.veins.map((pts) => {
    const vectors = pts.map(([x, y, z]) => new THREE.Vector3(x * 1.006, y - surfBaseY, z * 1.006));
    return new THREE.BufferGeometry().setFromPoints(vectors);
  });
  const calyxMat = new THREE.MeshStandardMaterial({ color: 0x346b3b, roughness: 0.72 });
  const surfCalyxGeom = new THREE.CylinderGeometry(0.11, 0.06, 0.34, 8);

  // --- 3. Brugmansia (benamar2012, K_G > 0) ---
  const brugRes = benamar2012.generateBrugmansiaCorolla({
    ...benamar2012.PARAMS_BRUGMANSIA,
    nVeins: 5,
    hOverR0: 2.1,
    sfTilde: 1.28,
    sSegments: isMobile ? 30 : 40,
    uPerLobe: isMobile ? 14 : 18,
  });
  // Alinear la base superior del cáliz al origen local (0,0,0) para que la campana cuelgue en -Y
  const brugAnchorY = 1.75;
  const brugGeom = toBufferGeometry(brugRes.mesh);
  brugGeom.translate(0, -brugAnchorY, 0);
  const brugMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const brugVeinMat = new THREE.MeshStandardMaterial({ color: 0x9aa94f, roughness: 0.56 });
  const brugVeinGeoms = brugRes.veins.map((pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y - brugAnchorY, z)));
    return new THREE.TubeGeometry(curve, isMobile ? 20 : 28, 0.026, 6, false);
  });
  const brugCalyxGeom = new THREE.CylinderGeometry(0.14, 0.24, 0.58, 10);

  // --- 4. Orquídea (huang_liu, centerAtOrigin: false, pétalos compartidos) ---
  const orchidRes = huangLiu.generateMorphoRibbon(
    {
      ...huangLiu.PARAMS,
      eta: 0.075,
      xi: 0.095,
      W: 0.24,
      lengthOverWidth: 7.0,
      lengthSegments: isMobile ? 54 : 76,
      widthSegments: isMobile ? 10 : 14,
    },
    { petalTaper: true, centerAtOrigin: false }
  );
  const orchidPetalGeom = toBufferGeometry(orchidRes.mesh);
  const orchidMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const orchidLabellumGeom = new THREE.SphereGeometry(0.24, 12, 10);
  const orchidLabellumMat = new THREE.MeshStandardMaterial({
    color: 0xe6a139,
    emissive: 0x421a08,
    roughness: 0.38,
  });
  const orchidCrownGeom = new THREE.TorusGeometry(0.26, 0.045, 8, 20);
  const orchidCrownMat = new THREE.MeshStandardMaterial({
    color: 0xd94b8c,
    emissive: 0x3a0c23,
    roughness: 0.4,
  });

  // --- 5. Estrella de 5 pétalos (kitazawa2015, alpha = 2.0) ---
  const starParams = { ...kitazawa2015.PARAMS, alpha: 2.0, maxPrimordia: 10 };
  const starSim = kitazawa2015.simulatePhyllotaxis(starParams);
  const starFinal = starSim.frames[starSim.frames.length - 1];
  const starMerosity = starSim.diagnostics.merosity;
  const starWorldScale = 0.042;
  const starMeristemGeom = new THREE.SphereGeometry(
    starParams.R0 * starWorldScale,
    22,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.55
  );
  const starMeristemMat = new THREE.MeshStandardMaterial({
    color: 0x3b8c52,
    emissive: 0x0e2a16,
    roughness: 0.52,
  });
  const starBudGeom = new THREE.SphereGeometry(0.11, 10, 8);
  const starPetalGeom = toBufferGeometry(kitazawa2015.buildFloralOrganMesh(14, 10));
  const starW1BudMat = new THREE.MeshStandardMaterial({ color: 0xf26d8d, emissive: 0x2b0a15, roughness: 0.38 });
  const starW2BudMat = new THREE.MeshStandardMaterial({ color: 0xf7d8c4, emissive: 0x26160c, roughness: 0.38 });
  const starW1PetalMat = new THREE.MeshStandardMaterial({
    color: 0xf27999,
    emissive: 0x2d0815,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  const starW2PetalMat = new THREE.MeshStandardMaterial({
    color: 0xfce7d4,
    emissive: 0x1e130b,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });

  // --- 6. Hibisco iridiscente (lugo2023) ---
  const hibParams = {
    ...lugo2023.PARAMS,
    compressiveStrain: 0.24,
    uSegments: isMobile ? 28 : 38,
    vSegments: isMobile ? 18 : 26,
  };
  const hibRes = lugo2023.generateHibiscusFlower(hibParams);
  const hibPetalGeom = toBufferGeometry(hibRes.petals[0].mesh);
  const hibLightDir = new THREE.Vector3(0.55, 0.82, 0.55).normalize();
  const hibShaderMat = new THREE.ShaderMaterial({
    vertexShader: hibRes.shader.vertexShader,
    fragmentShader: hibRes.shader.fragmentShader,
    side: THREE.DoubleSide,
    uniforms: {
      uLambdaCNm: { value: hibRes.shader.uniforms.uLambdaCNm },
      uAmplitudeNm: { value: hibRes.shader.uniforms.uAmplitudeNm },
      uIridescence: { value: hibRes.shader.uniforms.uIridescence },
      uTurgorDispersion: { value: hibRes.shader.uniforms.uTurgorDispersion },
      uPurpleEnd: { value: hibRes.shader.uniforms.uPurpleEnd },
      uLightDir: { value: hibLightDir },
    },
  });
  const hibColGeom = new THREE.CylinderGeometry(0.045, 0.085, 0.72, 10);
  const hibColMat = new THREE.MeshStandardMaterial({ color: 0x7a1230, roughness: 0.45 });
  const hibAntherGeom = new THREE.SphereGeometry(0.032, 6, 6);
  const hibAntherMat = new THREE.MeshStandardMaterial({
    color: 0xf7c53b,
    emissive: 0x3b2500,
    roughness: 0.45,
  });
  const hibStigmaGeom = new THREE.SphereGeometry(0.048, 7, 7);
  const hibStigmaMat = new THREE.MeshStandardMaterial({ color: 0x4b0820, roughness: 0.7 });

  // --- 7. Girasol (vogel1979 — Helianthus annuus) ---
  const sunParams = {
    ...vogel1979.PARAMS,
    numFlorets: 380,
    numRayPetals: 34,
    rayUSegs: isMobile ? 10 : 14,
    rayVSegs: isMobile ? 4 : 6,
  };
  const sunDiskData = vogel1979.generateSunflowerDisk(sunParams);
  const sunRayCrown = vogel1979.generateRayCrown(sunParams);
  const sunFloretGeom = new THREE.SphereGeometry(1.0, 6, 5);
  const sunFloretMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
  });
  const sunRayGeom = toBufferGeometry(vogel1979.buildRayPetalMesh(sunParams));
  const sunRayMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  // Base del capítulo (receptáculo verde-marrón + 21 brácteas involucrales)
  const sunBaseDiskGeom = new THREE.SphereGeometry(
    sunDiskData.diskRadius * 1.01,
    24,
    12,
    0,
    Math.PI * 2,
    Math.PI * 0.48,
    Math.PI * 0.52
  );
  const sunBaseDiskMat = new THREE.MeshStandardMaterial({
    color: 0x2f5e2c,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const sunDiskBackingGeom = new THREE.CircleGeometry(sunDiskData.diskRadius * 0.99, 28);
  sunDiskBackingGeom.rotateX(-Math.PI / 2);
  const sunDiskBackingMat = new THREE.MeshStandardMaterial({ color: 0x26170b, roughness: 0.9 });
  const sunBractGeom = toBufferGeometry(vogel1979.buildBractMesh());
  const sunBractMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });

  return {
    createLily() {
      const g = new THREE.Group();
      lilyRes.tepals.forEach((tepal) => {
        const m = new THREE.Mesh(tepal.isInner ? lilyInnerGeom : lilyOuterGeom, lilyMat);
        m.rotation.y = tepal.azimuth;
        m.position.y = tepal.yOffset;
        g.add(m);
      });
      const pistil = new THREE.Mesh(lilyPistilGeom, lilyPistilMat);
      pistil.position.y = 0.65;
      g.add(pistil);
      const stigma = new THREE.Mesh(lilyStigmaGeom, lilyPistilMat);
      stigma.position.y = 1.32;
      stigma.scale.set(1.15, 0.75, 1.15);
      g.add(stigma);
      for (let k = 0; k < 6; k++) {
        const holder = new THREE.Group();
        holder.rotation.y = (k * Math.PI * 2) / 6 + 0.25;
        const pivot = new THREE.Group();
        pivot.position.set(0.04, 0.04, 0);
        pivot.rotation.z = -0.32;
        const fil = new THREE.Mesh(lilyFilamentGeom, lilyPistilMat);
        const anther = new THREE.Mesh(lilyAntherGeom, lilyAntherMat);
        anther.position.set(0, 1.14, 0);
        anther.rotation.z = Math.PI * 0.38;
        pivot.add(fil, anther);
        holder.add(pivot);
        g.add(holder);
      }
      return g;
    },

    createSurfinia() {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(surfGeom, surfMat));
      surfVeinGeoms.forEach((vg) => g.add(new THREE.Line(vg, surfVeinMat)));
      const calyx = new THREE.Mesh(surfCalyxGeom, calyxMat);
      calyx.position.y = -0.14;
      g.add(calyx);
      return g;
    },

    createBrugmansia() {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(brugGeom, brugMat));
      brugVeinGeoms.forEach((vg) => g.add(new THREE.Mesh(vg, brugVeinMat)));
      const calyx = new THREE.Mesh(brugCalyxGeom, calyxMat);
      calyx.position.y = -0.14;
      g.add(calyx);
      return g;
    },

    createOrchid() {
      const g = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const holder = new THREE.Group();
        const m = new THREE.Mesh(orchidPetalGeom, orchidMat);
        m.scale.setScalar(0.6);
        m.rotation.z = 0.86;
        holder.add(m);
        holder.rotation.y = (k * Math.PI * 2) / 5;
        g.add(holder);
      }
      const lab = new THREE.Mesh(orchidLabellumGeom, orchidLabellumMat);
      lab.scale.set(1.2, 0.72, 1.0);
      g.add(lab);
      const crown = new THREE.Mesh(orchidCrownGeom, orchidCrownMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 0.08;
      g.add(crown);
      return g;
    },

    createStar() {
      const g = new THREE.Group();
      const meristem = new THREE.Mesh(starMeristemGeom, starMeristemMat);
      meristem.scale.set(1, 0.42, 1);
      g.add(meristem);

      starFinal.primordia.forEach((pr) => {
        const isFirst = pr.id <= starMerosity;
        const rWorld = pr.r * starWorldScale;
        const x = rWorld * Math.cos(pr.theta);
        const z = rWorld * Math.sin(pr.theta);

        const bud = new THREE.Mesh(starBudGeom, isFirst ? starW1BudMat : starW2BudMat);
        bud.position.set(x, 0.05, z);
        g.add(bud);

        const growth = Math.min(1.0, Math.max(0.0, (pr.r - starParams.R0) / (starParams.Vtau * 2.1) + pr.age * 0.12));
        if (growth > 0.1) {
          const petal = new THREE.Mesh(starPetalGeom, isFirst ? starW1PetalMat : starW2PetalMat);
          const s = (isFirst ? 0.96 : 0.62) * growth;
          petal.scale.setScalar(s);
          petal.position.set(x, 0.03 + (isFirst ? 0.0 : 0.07), z);
          petal.rotation.y = -pr.theta;
          g.add(petal);
        }
      });
      return g;
    },

    createHibiscus() {
      const g = new THREE.Group();
      hibRes.petals.forEach((pt) => {
        const m = new THREE.Mesh(hibPetalGeom, hibShaderMat);
        m.rotation.y = pt.azimuth;
        m.position.y = pt.yOffset;
        g.add(m);
      });
      const col = new THREE.Mesh(hibColGeom, hibColMat);
      col.position.y = 0.34;
      g.add(col);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.39996;
        const h = 0.25 + (i / 22) * 0.38;
        const r = 0.092 + 0.028 * Math.sin(i);
        const anther = new THREE.Mesh(hibAntherGeom, hibAntherMat);
        anther.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
        g.add(anther);
      }
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        const st = new THREE.Mesh(hibStigmaGeom, hibStigmaMat);
        st.position.set(Math.cos(a) * 0.068, 0.72, Math.sin(a) * 0.068);
        g.add(st);
      }
      return g;
    },

    createSunflower() {
      const g = new THREE.Group();

      // 1. Disco central: ~380 flósculos de Vogel (1979) en UN solo InstancedMesh
      const florets = sunDiskData.florets;
      const floretInst = new THREE.InstancedMesh(sunFloretGeom, sunFloretMat, florets.length);
      const dummy = new THREE.Object3D();
      const up = new THREE.Vector3(0, 1, 0);
      const normalVec = new THREE.Vector3();
      const col = new THREE.Color();

      for (let i = 0; i < florets.length; i++) {
        const f = florets[i];
        dummy.position.set(f.position[0], f.position[1], f.position[2]);
        normalVec.set(f.normal[0], f.normal[1], f.normal[2]).normalize();
        dummy.quaternion.setFromUnitVectors(up, normalVec);
        dummy.scale.set(f.scale[0], f.scale[1], f.scale[2]);
        dummy.updateMatrix();
        floretInst.setMatrixAt(i, dummy.matrix);
        col.setRGB(f.color[0], f.color[1], f.color[2]);
        floretInst.setColorAt(i, col);
      }
      floretInst.instanceMatrix.needsUpdate = true;
      floretInst.instanceColor.needsUpdate = true;
      g.add(floretInst);

      // Fondo oscuro del disco para que no se filtre luz entre flósculos
      const backing = new THREE.Mesh(sunDiskBackingGeom, sunDiskBackingMat);
      backing.position.y = 0.01;
      g.add(backing);

      // 2. Corona de 34 lígulas amarillas de Fibonacci en 2 anillos alternados (InstancedMesh)
      const rayInst = new THREE.InstancedMesh(sunRayGeom, sunRayMat, sunRayCrown.length);
      for (let i = 0; i < sunRayCrown.length; i++) {
        const r = sunRayCrown[i];
        dummy.position.set(r.position[0], r.position[1], r.position[2]);
        dummy.rotation.set(r.roll, -r.azimuth, r.pitch, 'YXZ');
        dummy.scale.set(r.scale[0], r.scale[1], r.scale[2]);
        dummy.updateMatrix();
        rayInst.setMatrixAt(i, dummy.matrix);
        col.setRGB(r.tint[0], r.tint[1], r.tint[2]);
        rayInst.setColorAt(i, col);
      }
      rayInst.instanceMatrix.needsUpdate = true;
      rayInst.instanceColor.needsUpdate = true;
      g.add(rayInst);

      // 3. Receptáculo verde y 21 brácteas involucrales detrás del capítulo
      const cup = new THREE.Mesh(sunBaseDiskGeom, sunBaseDiskMat);
      cup.scale.set(1, 0.36, 1);
      cup.position.y = 0.02;
      g.add(cup);

      const nBracts = sunParams.numInvolucreBracts;
      const bractInst = new THREE.InstancedMesh(sunBractGeom, sunBractMat, nBracts);
      for (let i = 0; i < nBracts; i++) {
        const a = (i * Math.PI * 2) / nBracts;
        const rAttach = sunDiskData.diskRadius * 0.72;
        dummy.position.set(rAttach * Math.cos(a), -0.1, rAttach * Math.sin(a));
        dummy.rotation.set(0, -a, -0.35 + (i % 2) * 0.12, 'YXZ');
        dummy.scale.setScalar(0.92 + (i % 2) * 0.14);
        dummy.updateMatrix();
        bractInst.setMatrixAt(i, dummy.matrix);
      }
      bractInst.instanceMatrix.needsUpdate = true;
      g.add(bractInst);

      return g;
    },

    updateHibiscusShader(t) {
      const wave = 0.5 - 0.5 * Math.cos(t * 0.58);
      hibParams.compressiveStrain = 0.09 + 0.21 * wave;
      const b = lugo2023.computeBilayerBuckling(hibParams);
      hibShaderMat.uniforms.uIridescence.value = Math.max(0.35, b.iridescenceStrength);
      hibShaderMat.uniforms.uAmplitudeNm.value = b.amplitudeNm;
      hibLightDir.set(Math.cos(t * 0.7) * 0.78, 0.84, Math.sin(t * 0.7) * 0.78).normalize();
    },
  };
}

/**
 * Construye el lazo navideño rojo carmesí con ribetes y nudo dorados en el punto de amarre.
 */
function createRibbonBow(tieY) {
  const bowGroup = new THREE.Group();
  bowGroup.position.y = tieY;

  const velvetRed = new THREE.MeshStandardMaterial({
    color: 0xb61e2e,
    emissive: 0x260508,
    roughness: 0.42,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const satinGold = new THREE.MeshStandardMaterial({
    color: 0xeac267,
    emissive: 0x3b2605,
    roughness: 0.26,
    metalness: 0.82,
  });

  // Banda envolvente alrededor de los tallos
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.275, 0.48, 24, 1, true), velvetRed);
  bowGroup.add(wrap);

  // Dos anillos dorados en los bordes superior e inferior del amarre
  const trimGeom = new THREE.TorusGeometry(0.285, 0.022, 10, 28);
  const topTrim = new THREE.Mesh(trimGeom, satinGold);
  topTrim.rotation.x = Math.PI / 2;
  topTrim.position.y = 0.23;
  const botTrim = new THREE.Mesh(trimGeom, satinGold);
  botTrim.rotation.x = Math.PI / 2;
  botTrim.position.y = -0.23;
  bowGroup.add(topTrim, botTrim);

  // Moño frontal (dos orejas curvas + nudo dorado + dos caídas ondeantes)
  const frontBow = new THREE.Group();
  frontBow.position.set(0, 0.02, 0.29);
  bowGroup.add(frontBow);

  // Nudo central dorado-rojo
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), satinGold);
  knot.scale.set(1.15, 0.92, 0.85);
  frontBow.add(knot);

  // Lazos izquierdo y derecho
  [-1, 1].forEach((side) => {
    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.34, 0.24, 0.14),
      new THREE.Vector3(side * 0.56, 0.04, 0.04),
      new THREE.Vector3(side * 0.32, -0.16, 0.08),
      new THREE.Vector3(0, -0.02, 0),
    ]);
    const loopMesh = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 28, 0.068, 10, false), velvetRed);
    loopMesh.scale.set(1, 1, 0.52);
    frontBow.add(loopMesh);

    // Ribete dorado acompañando cada lazo
    const goldEdge = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 24, 0.016, 6, false), satinGold);
    goldEdge.position.z = 0.036;
    goldEdge.scale.set(1, 1, 0.55);
    frontBow.add(goldEdge);

    // Caída de cinta ondeante hacia abajo
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.04, -0.04, 0.02),
      new THREE.Vector3(side * 0.18, -0.45, 0.14),
      new THREE.Vector3(side * 0.30, -0.92, 0.04),
      new THREE.Vector3(side * 0.36, -1.32, 0.12),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.052, 8, false), velvetRed);
    tail.scale.set(1, 1, 0.32);
    frontBow.add(tail);

    const tailGold = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 20, 0.013, 6, false), satinGold);
    tailGold.position.z = 0.02;
    frontBow.add(tailGold);
  });

  return bowGroup;
}

/**
 * Inicializa y anima el Ramo de Navidad 3D.
 */
function initBouquet() {
  const isMobile = window.innerWidth < 768;
  const canvas = document.getElementById('bouquet-canvas');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.75 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070d19, 0.045);

  const aspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 46 : 40, aspect, 0.1, 80);
  camera.position.set(0.0, 2.05, aspect < 0.85 ? 9.4 : 7.6);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0.0, 0.62, 0.0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 4.2;
  controls.maxDistance = 13.5;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI * 0.76;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.55;

  // --- Iluminación cálida de estudio navideño ---
  scene.add(new THREE.HemisphereLight(0xfff4df, 0x1d2a45, 0.95));

  const keyLight = new THREE.DirectionalLight(0xfff2da, 1.9);
  keyLight.position.set(4.2, 6.5, 4.8);
  scene.add(keyLight);

  const warmGlow = new THREE.PointLight(0xffc978, 2.2, 16, 1.4);
  warmGlow.position.set(-3.2, 2.8, 3.6);
  scene.add(warmGlow);

  const coolRim = new THREE.DirectionalLight(0x9ec4ff, 0.8);
  coolRim.position.set(-4.5, 3.0, -4.5);
  scene.add(coolRim);

  const backGold = new THREE.PointLight(0xf6be68, 1.8, 14, 1.4);
  backGold.position.set(1.5, 1.5, -4.5);
  scene.add(backGold);

  // --- Contenedor principal del Ramo ---
  const bouquetRoot = new THREE.Group();
  scene.add(bouquetRoot);

  const assets = createSharedFloralAssets(isMobile);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2d6634, roughness: 0.72, metalness: 0.04 });
  const leafGeom = createLeafGeometry();
  const leafMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const TIE_Y = -0.52;
  const BASE_Y = -2.02;

  /**
   * Composición florística equilibrada de las 15 flores (sin solapamientos):
   *   - 2 Lirios (centro)
   *   - 2 Girasoles (zona media-alta en ángulos opuestos ~75° y ~255°)
   *   - 3 Surfinias y 2 Hibiscos (volumen medio del ramo)
   *   - 2 Brugmansias (campanas colgantes en costados 0° y 180°)
   *   - 2 Orquídeas y 2 Estrellas de 5 pétalos (contorno exterior)
   */
  const flowerLayout = [
    // Corona central: 2 Lirios
    { type: 'lily', angleDeg: 15, r: 0.36, y: 2.62, scale: 0.54, tilt: 0.22 },
    { type: 'lily', angleDeg: 195, r: 0.38, y: 2.48, scale: 0.52, tilt: 0.24 },

    // Zona media-alta y cuerpo: 2 Girasoles (~75° y ~255°) + 3 Surfinias + 2 Hibiscos
    { type: 'sunflower', angleDeg: 75, r: 1.14, y: 2.04, scale: 0.45, tilt: 0.64 },
    { type: 'surfinia', angleDeg: 135, r: 1.08, y: 1.82, scale: 0.46, tilt: 0.56 },
    { type: 'hibiscus', angleDeg: 195, r: 1.10, y: 1.86, scale: 0.46, tilt: 0.60 },
    { type: 'sunflower', angleDeg: 255, r: 1.14, y: 2.02, scale: 0.45, tilt: 0.64 },
    { type: 'surfinia', angleDeg: 314, r: 1.08, y: 1.82, scale: 0.46, tilt: 0.54 },
    { type: 'hibiscus', angleDeg: 356, r: 1.08, y: 1.98, scale: 0.46, tilt: 0.58 },
    { type: 'surfinia', angleDeg: 32, r: 1.14, y: 1.62, scale: 0.46, tilt: 0.60 },

    // Costados y contorno exterior (6 flores): 2 Brugmansias + 2 Orquídeas + 2 Estrellas
    { type: 'brugmansia', angleDeg: 0, r: 1.68, y: 1.44, scale: 0.42, tilt: 0.36, hanging: true },
    { type: 'star', angleDeg: 58, r: 1.46, y: 1.04, scale: 0.37, tilt: 0.90 },
    { type: 'orchid', angleDeg: 116, r: 1.46, y: 1.12, scale: 0.44, tilt: 0.84 },
    { type: 'brugmansia', angleDeg: 180, r: 1.68, y: 1.42, scale: 0.42, tilt: 0.36, hanging: true },
    { type: 'star', angleDeg: 234, r: 1.46, y: 1.04, scale: 0.37, tilt: 0.90 },
    { type: 'orchid', angleDeg: 288, r: 1.46, y: 1.12, scale: 0.44, tilt: 0.84 },
  ];

  const animatedNodes = [];
  const upVec = new THREE.Vector3(0, 1, 0);

  flowerLayout.forEach((spec, idx) => {
    const rad = (spec.angleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    const headPos = new THREE.Vector3(cosA * spec.r, spec.y, sinA * spec.r);

    // Cada tallo converge suavemente al punto de amarre y se abre en la base opuesta
    const tieR = 0.06 + (idx % 3) * 0.048;
    const tiePos = new THREE.Vector3(cosA * tieR, TIE_Y, sinA * tieR);
    const midY = (spec.y + TIE_Y) * 0.48;
    const midR = spec.r * (spec.hanging ? 0.82 : 0.56);
    const midPos = new THREE.Vector3(cosA * midR, midY + (spec.hanging ? 0.35 : 0.0), sinA * midR);

    // Los tallos cruzan suavemente el amarre en espiral de florista
    const botAngle = rad + Math.PI + 0.35;
    const botR = 0.22 + (idx % 4) * 0.095;
    const botPos = new THREE.Vector3(
      Math.cos(botAngle) * botR,
      BASE_Y + (idx % 3) * 0.08,
      Math.sin(botAngle) * botR
    );

    const stemPoints = spec.hanging
      ? [
          botPos,
          tiePos,
          new THREE.Vector3(cosA * (spec.r * 0.68), spec.y * 0.62, sinA * (spec.r * 0.68)),
          new THREE.Vector3(cosA * (spec.r * 0.94), spec.y + 0.28, sinA * (spec.r * 0.94)),
          headPos,
        ]
      : [botPos, tiePos, midPos, headPos];

    const stemCurve = new THREE.CatmullRomCurve3(stemPoints);
    const stemRadius = spec.type === 'lily' || spec.type === 'sunflower' ? 0.044 : 0.036;
    const stemMesh = new THREE.Mesh(
      new THREE.TubeGeometry(stemCurve, isMobile ? 22 : 30, stemRadius, 7, false),
      stemMat
    );
    bouquetRoot.add(stemMesh);

    // Crear instancia de la flor con geometrías compartidas
    let flowerObj;
    if (spec.type === 'lily') flowerObj = assets.createLily();
    else if (spec.type === 'sunflower') flowerObj = assets.createSunflower();
    else if (spec.type === 'surfinia') flowerObj = assets.createSurfinia();
    else if (spec.type === 'brugmansia') flowerObj = assets.createBrugmansia();
    else if (spec.type === 'orchid') flowerObj = assets.createOrchid();
    else if (spec.type === 'star') flowerObj = assets.createStar();
    else flowerObj = assets.createHibiscus();

    // Contenedor pivote en la punta del tallo para orientación natural y respiración suave
    const headAnchor = new THREE.Group();
    headAnchor.position.copy(headPos);

    if (spec.hanging) {
      // Las Brugmansias cuelgan graciosamente inclinando su campana hacia el exterior
      const outwardAxis = new THREE.Vector3(-sinA, 0, cosA).normalize();
      headAnchor.quaternion.setFromAxisAngle(outwardAxis, spec.tilt);
    } else {
      // Orientar la corola hacia arriba y hacia afuera del centro del ramo
      const dir = new THREE.Vector3(
        cosA * Math.sin(spec.tilt),
        Math.cos(spec.tilt),
        sinA * Math.sin(spec.tilt)
      ).normalize();
      headAnchor.quaternion.setFromUnitVectors(upVec, dir);
    }

    const swayPivot = new THREE.Group();
    flowerObj.scale.setScalar(spec.scale);
    flowerObj.rotation.y = rad + idx * 0.7;
    swayPivot.add(flowerObj);
    headAnchor.add(swayPivot);
    bouquetRoot.add(headAnchor);

    animatedNodes.push({
      node: swayPivot,
      baseScale: 1.0,
      phase: idx * 0.85,
      swayAmp: spec.hanging ? 0.075 : 0.036,
      breathAmp: spec.hanging ? 0.025 : 0.022,
      speed: spec.hanging ? 1.05 : 1.25 + (idx % 3) * 0.18,
    });
  });

  // --- Collar de hojas de follaje simples enmarcando el ramo ---
  const leafCount = isMobile ? 14 : 18;
  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.14;
    const isOuter = i % 2 === 0;
    const r = isOuter ? 0.56 : 0.38;
    const y = isOuter ? 0.34 : 0.76;

    const leafPivot = new THREE.Group();
    leafPivot.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    leafPivot.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));

    const leafMesh = new THREE.Mesh(leafGeom, leafMat);
    const lScale = isOuter ? 1.08 + (i % 3) * 0.08 : 0.86;
    leafMesh.scale.setScalar(lScale);
    leafMesh.rotation.x = isOuter ? 0.38 : -0.18;
    leafPivot.add(leafMesh);
    bouquetRoot.add(leafPivot);

    animatedNodes.push({
      node: leafMesh,
      baseScale: lScale,
      phase: i * 0.65,
      swayAmp: 0.03,
      breathAmp: 0.0,
      speed: 1.15,
      baseRotX: leafMesh.rotation.x,
    });
  }

  // --- Lazo dorado y rojo en el punto de amarre ---
  bouquetRoot.add(createRibbonBow(TIE_Y));

  // --- Polvo dorado flotando suavemente alrededor del ramo ---
  const glowTex = createGlowTexture();
  const dustCount = isMobile ? 140 : 240;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSpeeds = new Float32Array(dustCount);
  const dustPhases = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const r = 1.6 + Math.random() * 4.2;
    const a = Math.random() * Math.PI * 2;
    dustPositions[i * 3] = Math.cos(a) * r;
    dustPositions[i * 3 + 1] = -2.4 + Math.random() * 6.4;
    dustPositions[i * 3 + 2] = Math.sin(a) * r;
    dustSpeeds[i] = 0.14 + Math.random() * 0.24;
    dustPhases[i] = Math.random() * Math.PI * 2;
  }

  const dustGeom = new THREE.BufferGeometry();
  const dustAttr = new THREE.BufferAttribute(dustPositions, 3);
  dustAttr.setUsage(THREE.DynamicDrawUsage);
  dustGeom.setAttribute('position', dustAttr);

  const dustPoints = new THREE.Points(
    dustGeom,
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xf8d98b,
      size: isMobile ? 0.14 : 0.13,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(dustPoints);

  // --- Ajuste responsivo de ventana ---
  window.addEventListener('resize', () => {
    const newAspect = window.innerWidth / window.innerHeight;
    camera.fov = newAspect < 0.85 ? 46 : 40;
    camera.aspect = newAspect;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --- Bucle de animación ligero (cero dispose(), cero clonación) ---
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // 1. Respiración y mecida orgánica del ramo y sus flores
    bouquetRoot.position.y = Math.sin(t * 0.9) * 0.055;

    for (let i = 0; i < animatedNodes.length; i++) {
      const item = animatedNodes[i];
      const s1 = Math.sin(t * item.speed + item.phase);
      const s2 = Math.cos(t * item.speed * 0.78 + item.phase);
      if (item.baseRotX !== undefined) {
        item.node.rotation.x = item.baseRotX + s1 * item.swayAmp;
      } else {
        item.node.rotation.x = s1 * item.swayAmp;
        item.node.rotation.z = s2 * item.swayAmp;
        if (item.breathAmp > 0) {
          item.node.scale.setScalar(item.baseScale + s1 * item.breathAmp);
        }
      }
    }

    // 2. Iridiscencia viva en GPU para los 2 hibiscos (solo uniforms)
    assets.updateHibiscusShader(t);

    // 3. Polvo dorado flotando suavemente hacia arriba
    for (let i = 0; i < dustCount; i++) {
      let y = dustAttr.getY(i) + dustSpeeds[i] * dt;
      const x = dustAttr.getX(i) + Math.sin(t * 0.65 + dustPhases[i]) * 0.09 * dt;
      if (y > 4.1) y = -2.4;
      dustAttr.setXY(i, x, y);
    }
    dustAttr.needsUpdate = true;
    dustPoints.rotation.y += dt * 0.04;

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

initBouquet();
