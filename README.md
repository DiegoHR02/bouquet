# Morphoelastic 3D Botanical Bouquet (`DiegoHR02/bouquet`)

A minimalist, interactive 3D botanical bouquet built with vanilla **HTML, CSS, and JavaScript (ES Modules)** and **Three.js via CDN**, assembling **15 mathematically generated flowers** across **6 pure morphoelasticity and phyllotaxis modules** (`js/morpho/`) with zero external physics engines or build steps.

Designed to be lightweight and touch-responsive on mobile phones as well as desktop browsers, the scene pairs a clean, distraction-free visual presentation (orbitable 3D bouquet, warm studio lighting, drifting golden dust, and a single floating greeting) with rigorous, self-contained continuum mechanics and phyllotactic geometry under the hood.

### Bouquet Composition (15 Flowers)

| Species / Form | Count | Placement in Bouquet | Pure Math Module | Physical Mechanism |
| --- | :---: | --- | --- | --- |
| **Lily** (*Lilium casablanca*) | 2 | Central crown | `js/morpho/liang2011.js` | Marginal longitudinal growth & FvK curvature reversal |
| **Sunflower** (*Helianthus annuus*) | 2 | Mid-upper opposing flanks ($75^\circ, 255^\circ$) | `js/morpho/vogel1979.js` | Golden-angle cyclotron spiral & Fibonacci ray crown |
| **Surfinia** (*Petunia*, $K_{\mathrm{G}} < 0$) | 3 | Mid-body volume | `js/morpho/benamar2012.js` | Constant negative-$K_{\mathrm{G}}$ pseudosphere & cusp rim ruffling |
| **Hibiscus** (*Hibiscus trionum*) | 2 | Mid-body volume | `js/morpho/lugo2023.js` | Cuticular bilayer buckling & structural diffraction iridescence |
| **Brugmansia** ($K_{\mathrm{G}} > 0$) | 2 | Left & right cascading flanks ($0^\circ, 180^\circ$) | `js/morpho/benamar2012.js` | Piecewise positive-$K_{\mathrm{G}}$ lobes regularized by $n=5$ veins |
| **Orchid** (*Dendrobium* / *Prosthechea*) | 2 | Outer rim accents | `js/morpho/huang_liu.js` | Parabolic-growth ribbon twist-to-helix bifurcation |
| **5-Petal Star** (*Silene coeli-rosa*) | 2 | Outer rim accents | `js/morpho/kitazawa2015.js` | Sequential initiation with temporally decaying inhibition ($\alpha = 2$) |

All 15 flowers are connected by curved green stems (`CatmullRomCurve3` + `TubeGeometry`) converging into a crimson-and-gold tie ribbon, framed by shared botanical foliage leaves.

---

## How to Run Locally

Because the application uses native ES Modules (`import` / `export`) and an HTML `importmap` for Three.js, serve the root directory over HTTP rather than opening `index.html` directly via `file://`:

```bash
# Option 1: Python 3
python -m http.server 8000

# Option 2: Node.js
npx serve .
```

Then open `http://localhost:8000` (or the URL printed by `serve`) in your browser.

> **GitHub Pages Deployment:** Since the project relies solely on static assets and Three.js via jsDelivr CDN with no build step, it can be deployed directly from the `main` branch using **GitHub Pages** (Settings → Pages → Deploy from branch `main`, root `/`).

---

## Repository Structure

```text
bouquet/
├── .gitignore
├── README.md
├── index.html                  # Full-viewport 3D canvas, Three.js importmap, and floating greeting
├── css/
│   └── styles.css              # Warm nocturnal vignette, touch-safe viewport, floating typography
└── js/
    ├── bouquet.js              # 3D bouquet assembly, instancing, curved stems, ribbon, lighting, loop
    └── morpho/                 # Pure mathematical ES modules (zero Three.js dependencies)
        ├── liang2011.js        # Lily: lenticular FvK shell & marginal growth opening
        ├── benamar2012.js      # Sympetalous corollas: K_G < 0 pseudosphere & K_G > 0 lobed bell
        ├── huang_liu.js        # Morphoelastic ribbon: parabolic growth, twist & helix via quaternions
        ├── kitazawa2015.js     # Dynamical phyllotaxis: sequential initiation & 4/5-merous whorls
        ├── lugo2023.js         # Hibiscus trionum: bilayer buckling & optical diffraction GLSL shader
        └── vogel1979.js        # Sunflower: Vogel cyclotron spiral, domed disk & Fibonacci ligules
```

Every file inside `js/morpho/` is a **pure mathematical module** decoupled from Three.js. Physical constants and geometric parameters are exposed at the top of each module (`PARAMS`, `PARAMS_SURFINIA`, `PARAMS_BRUGMANSIA`) so they can be inspected, validated in Node.js, or tuned independently of rendering.

---

## Performance & Rendering Architecture

The rendering pipeline in `js/bouquet.js` is engineered for smooth frame rates on both mobile GPUs and desktop displays:

- **Shared `BufferGeometry` & Materials:** Every flower species constructs its petal, sepal, vein, stamen, and foliage geometries **once** at startup and shares them across all instances in the bouquet (e.g., all 10 orchid petals across the 2 orchids share a single `BufferGeometry`, and all foliage leaves share one sculpted leaf mesh).
- **GPU Instancing (`THREE.InstancedMesh`):** Each *Helianthus annuus* capitulum draws its **380 domed disk florets** in a single instanced draw call (with per-instance matrices and radial maturation colors via `setMatrixAt` / `setColorAt`), plus dedicated `InstancedMesh` batches for its **34 Fibonacci ray petals** and **21 involucral bracts**.
- **GPU-Only Optical Iridescence:** Both *Hibiscus trionum* flowers share a single custom `THREE.ShaderMaterial` whose physical diffraction-grating uniforms (`uIridescence`, `uAmplitudeNm`, `uLightDir`) update smoothly in real time without touching vertex buffers.
- **Zero Per-Frame Allocation or Disposal:** There are **no `.dispose()` calls** and **no geometry rebuilds or clones** inside `requestAnimationFrame`. Motion is driven purely by lightweight transform breathing/swaying on flower pivots, GPU shader uniforms, and an in-place dynamic position buffer for floating golden dust.
- **Adaptive Mobile Scaling:** On viewports below `768 px`, pixel ratio is capped at `1.75`, subdivision density is trimmed cleanly across curved surfaces, and camera FOV / distance adjust automatically for portrait framing.

---

## Mathematical Foundations

### 1. Lily (*Lilium casablanca*) — `js/morpho/liang2011.js`

- **Primary Reference:** Liang, H., & Mahadevan, L. (2011). *PNAS*, 108(14), 5516–5521.
- **Physical Model:** Blooming of *Lilium casablanca* (3 inner petals + 3 outer sepals) is driven by excess **marginal longitudinal growth** relative to the midrib, which reverses global longitudinal curvature and triggers edge-localized ripples.
- **Governing Equations:**
  - In-plane longitudinal marginal growth strain profile:
    $$\varepsilon_{xx}^g(y) = g\left(\frac{y}{b}\right)^n + \gamma_e\,\exp\!\left(-\frac{b - |y|}{\ell_e}\right)$$
  - Intrinsic characteristic length $L$ of an elliptical lenticular shell with thickness $t(x, y) = t_0(1 - x^2/a^2 - y^2/b^2)$:
    $$L = \frac{ab}{t_0}\sqrt{\frac{1 - \nu^2}{4 + 2\nu + 5\left(a^2/b^2 + b^2/a^2\right)}}$$
  - Reduced inhomogeneous Föppl–von Kármán (FvK) algebraic system (Eqs. 11–13) for rescaled curvatures $\bar{\kappa}_i = \kappa_i L$, elastic strain $\beta$, and dimensionless growth $\beta_g = 2g/\bar{b}^2$:
    $$\bar{\kappa}_x \bar{\kappa}_y - \bar{\kappa}_{x0}\bar{\kappa}_{y0} = -\beta - \beta_g$$
    $$(1 + \nu - \beta)(\bar{\kappa}_x + \bar{\kappa}_y) = (1 + \nu)(\bar{\kappa}_{x0} + \bar{\kappa}_{y0})$$
    $$(1 - \nu + \beta)(\bar{\kappa}_x - \bar{\kappa}_y) = (1 - \nu)(\bar{\kappa}_{x0} - \bar{\kappa}_{y0})$$
  - Exact **pitchfork bifurcation threshold** for an initially spherical petal ($m = \bar{\kappa}_{x0}/\bar{\kappa}_{y0} = 1$, $\bar{\kappa}_{x0} = \bar{\kappa}_{y0} = \bar{\kappa}_0$):
    $$\beta_g^* = (1 - \nu) + \frac{1}{4}(1 - \nu)(3 + \nu)\bar{\kappa}_0^2$$
    For $\beta_g \ge \beta_g^*$, elastic stretching locks at $\beta = \nu - 1$ and curvatures bifurcate as $\bar{\kappa}_{x,y} = \frac{1+\nu}{2}\bar{\kappa}_0 \mp \sqrt{\beta_g - \beta_g^*}$.
  - General non-spherical petal ($0 \le m < 1$, Eq. 21) solved numerically for the unique physical root $\beta \in (\nu - 1, 1 + \nu)$:
    $$(1 + \nu - \beta)^2\left[4(1 - \nu + \beta)^2(\bar{\kappa}_{x0}\bar{\kappa}_{y0} - \beta - \beta_g) + (1 - \nu)^2(\bar{\kappa}_{x0} - \bar{\kappa}_{y0})^2\right] - (1 - \nu + \beta)^2(1 + \nu)^2(\bar{\kappa}_{x0} + \bar{\kappa}_{y0})^2 = 0$$
- **Exposed `PARAMS`:** `a = 3.0`, `b = 1.0`, `t0 = 0.1`, `nu = 0.3`, `kappaX0Bar = 0.55` (`0.52` in bouquet), `kappaY0Bar = 1.0`, `betaG = 1.55` (`2.05` in bouquet for full bloom), `g = 0.35`, `n = 4`, `edgeExpAmp = 0.45`, `edgeDecay = 0.22`, `rippleWaves = 6.0`, `rippleScale = 0.085`.

---

### 2. Surfinia / Petunia ($K_{\mathrm{G}} < 0$) — `js/morpho/benamar2012.js`

- **Primary Reference:** Ben Amar, M., Müller, M. M., & Trejo, M. (2012). *New Journal of Physics*, 14(8), 085014.
- **Physical Model:** Fused sympetalous trumpet corollas conform isometrically to a growth-imposed constant negative Gaussian curvature ($K_{\mathrm{G}} = -1\text{ cm}^{-2}$), forming an axisymmetric pseudosphere reinforced by $n = 5$ meridional veins until escaping Hilbert's cusp singularity via rim ruffling.
- **Governing Equations:**
  - Axisymmetric pseudospherical meridian (Eq. 5, rescaled by $\sqrt{|K_{\mathrm{G}}|}$) integrated with the arc-length constraint $(\partial_{\tilde{s}}\tilde{z})^2 + (\partial_{\tilde{s}}\tilde{\rho})^2 = 1$:
    $$\tilde{\rho}(\tilde{s}) = \tilde{\rho}_0\cosh\tilde{s} + \cos\alpha\,\sinh\tilde{s}$$
  - Circular cuspidal singularity radius and arc length (Eqs. 7–8; $\tilde{s}_c = \operatorname{arcsinh}(1/\tilde{\rho}_0)$ at $\alpha = \pi/2$):
    $$\tilde{\rho}_c = \sqrt{\tilde{\rho}_0^2 + \sin^2\alpha}, \qquad \tilde{s}_c = \operatorname{arccosh}\!\left[\frac{\tilde{\rho}_0\sqrt{\tilde{\rho}_0^2 + \sin^2\alpha} - \cos\alpha}{\tilde{\rho}_0^2 - \cos^2\alpha}\right]$$
  - Exact total dimensionless bending energy $\tilde{E}_T = (E_B + E_V)/\kappa$ with $n$ meridional rod-veins at $\alpha = \pi/2$ (Eq. 9, $m = \bar{\kappa}/\kappa = \nu - 1 \simeq -1/2$, $b = B\sqrt{|K_{\mathrm{G}}|}/\kappa$):
    $$\tilde{E}_T = \pi\tilde{\rho}_c^2\left[\frac{\arctan(\sinh\tilde{s}_f)}{\tilde{\rho}_0} + \operatorname{arctanh}(\tilde{\rho}_0\sinh\tilde{s}_f)\right] - \frac{1}{2}nb\tilde{s}_f + \frac{1}{2}nb\tilde{\rho}_c\operatorname{arctanh}(\tilde{\rho}_c\tanh\tilde{s}_f) - \pi(4 + 2m)\tilde{\rho}_0\sinh\tilde{s}_f$$
  - Near $\tilde{s}_f \to \tilde{s}_c$, meridional curvature $\tilde{K}_\perp$ diverges and the rim breaks axisymmetry into $n$-lobed ruffles aligned with the meridional veins.
- **Exposed `PARAMS_SURFINIA`:** `KG = -1.0`, `rho0Tilde = 0.10` (predicted optimum $\rho_0^{\min} = 0.10\text{ cm}$), `alpha = Math.PI / 2`, `sfFraction = 0.96` (`0.98` in bouquet), `nVeins = 5`, `mSaddle = -0.5`, `bVein = 300`, `rimRuffleAmp = 0.16` (`0.18` in bouquet).

---

### 3. *Brugmansia* ($K_{\mathrm{G}} > 0$) — `js/morpho/benamar2012.js`

- **Primary Reference:** Ben Amar, M., Müller, M. M., & Trejo, M. (2012), Figs. 4–5 and Eq. (14).
- **Physical Model:** Constant positive Gaussian curvature surfaces avoid polar spindle singularities by partitioning the hanging bell corolla into $n$ identical spherical-cap lobes joined along thick cylindrical reinforcing veins of radius $\tilde{r}_0$.
- **Governing Equations:**
  - Base polygon construction of $n$ circular arcs meeting at vein joints (Fig. 4a):
    $$R_0^n = \tilde{\rho}_0\,\frac{\sin\!\left[\tilde{L}_0 / (2\tilde{\rho}_0 n)\right]}{\sin(\pi/n)}$$
  - Ridge-regularization elastic energy around the $n$ reinforcing veins (Eq. 14) combined with rod-vein bending energy $E_V = \frac{B}{2}\int k^2\,ds$ ($B = \pi r_0^4 Y_V/4$):
    $$E_{\mathrm{ridges}} = \int_0^{\tilde{s}_f}\int_{u_c(s)}^{\pi/n} 2n\sqrt{G(n)}\left[\frac{h}{8}\mathcal{A}^{abcd}(g_{ab} - G_{ab})(g_{cd} - G_{cd}) + \frac{h^3}{24}\mathcal{A}^{abcd}k_{ab}k_{cd}\right]du\,ds$$
  - Energy minimization across $n \in \{3, \dots, 10\}$ reproduces the natural **optimal vein count $n^* \in \{4, 5, 6\}$** for realistic thickness ratios $\tilde{h}/\tilde{r}_0 \simeq 2$ (Fig. 5; $n^* = 5$ at $\tilde{h}/\tilde{r}_0 = 2.1$).
- **Exposed `PARAMS_BRUGMANSIA`:** `KG = 1.0`, `nVeins = 5`, `hOverR0 = 2.1`, `r0Tilde = 0.02`, `L0Tilde = 1.5`, `sfTilde = 1.28`, `alpha = Math.PI / 2`, `YS = 1.0`, `YV = 3.0`, `mSaddle = -0.5`.

---

### 4. Orchid / Morphoelastic Ribbon — `js/morpho/huang_liu.js`

- **Primary References:**
  - Huang, C., Wang, Z., Quinn, D., Suresh, S., & Hsia, K. J. (2018). *PNAS*, 115(49), 12359–12364.
  - Liu, H., Li, M., & Liu, D. (2025). *Morphoelastic ribbons: Differential growth-induced curvature and torsion*.
- **Physical Model:** Slender orchid petals (*Dendrobium helix*, *Prosthechea cochleata*) undergo transverse parabolic longitudinal growth ($n = 2$), bifurcating first from a flat ribbon to pure twisting and subsequently into a 3D helical state. In `js/bouquet.js`, five petals radiate from a shared orchid labellum using `centerAtOrigin: false` and a single shared `BufferGeometry`.
- **Governing Equations:**
  - Parabolic marginal growth strain ($n = 2$; Huang et al. Eq. 1; Liu et al. Eq. 51, where $\xi \equiv \beta$ and $a = 2W$):
    $$\varepsilon_g(y) = \beta\left(\frac{y}{W}\right)^2, \qquad G_{33}(X_2) = 1 + \xi\left(\frac{2X_2}{a}\right)^2$$
  - Geometric twist rate for small-to-moderate strain (Huang et al. Eq. 4):
    $$\alpha = \frac{\sqrt{2\beta + \beta^2}}{W}$$
  - Asymptotically reduced 1D dimensionless Mooney–Rivlin ribbon strain energy (Liu et al. Eq. 59, with $\eta = h/a$ and $K_i = \kappa_i a$):
    $$\Pi = \frac{1}{2}\left(\varepsilon + \frac{K_3^2}{24}\right)^2 + \frac{K_1^2}{24} + \frac{K_3^4}{1440} + \frac{K_3^2}{360}(20\eta^2 - 9\xi) - \frac{\varepsilon\xi}{3} + \frac{\xi^2}{10} + K_2^2\left(\frac{K_3^2 + 60\eta^2 - 8\xi}{1440} - \frac{(K_3^2 - 8\xi)^2}{80640\eta^2}\right)$$
  - Exact **primary pitchfork bifurcation** from flat to pure twisting (Liu et al. Eq. 64) and **secondary helical bifurcation** (Figs. 10 & 12):
    $$\xi^* = 5\eta^2, \qquad \hat{K}_3 = \pm 2\sqrt{2}\sqrt{\xi - 5\eta^2}, \qquad \xi^{**} \approx 5.3\eta^2$$
  - Centerline $\mathbf{r}(X_3)$ and orthonormal director frame $(\mathbf{d}_1, \mathbf{d}_2, \mathbf{d}_3)$ integrated via **4th-order Runge–Kutta (RK4)** from the unit-quaternion kinematics ODEs (Liu et al. Eqs. 65–67) with clamped base $\mathbf{q}(0) = (1, 0, 0, 0)$.
- **Exposed `PARAMS`:** `eta = 0.08` (`0.075` in bouquet), `xi = 0.075` (`0.095` in bouquet, inside helical regime), `nExponent = 2`, `W = 0.24`, `lengthOverWidth = 10` (`7.0` in bouquet), `handedness = 1`, `stiffMidvein = false`.

---

### 5. 5-Petal Star (*Silene coeli-rosa*) — `js/morpho/kitazawa2015.js`

- **Primary Reference:** Kitazawa, M. S., & Fujimoto, K. (2015). *PLOS Computational Biology*, 11(5), e1004145.
- **Physical Model:** Discrete floral merosity (tetramery vs. pentamery) emerges dynamically from sequential primordium initiation around a circular floral meristem of radius $R_0$, coupled to post-initiation mutual repulsion outside $r \ge R_0$.
- **Governing Equations:**
  - Euclidean distance in polar coordinates (Eq. 1):
    $$d_{ij} = \sqrt{R_0^2 + r_j^2 - 2R_0 r_j \cos(\theta - \theta_j)}$$
  - Sequential **initiation inhibition potential** with temporal decay rate $\alpha \ge 0$ (Eq. 2; new primordium $i$ forms at $\arg\min_\theta U_{\mathrm{ini}}(\theta)$):
    $$U_{\mathrm{ini}}(\theta) = \sum_{j=1}^{i-1} \exp\!\left(-\alpha(i - j - 1)\right)\exp\!\left(-\frac{d_{ij}}{\lambda_{\mathrm{ini}}}\right)$$
  - Post-initiation **mutual repulsion potential** in $r_k \ge R_0$ (Eq. 3):
    $$U_{g,k}(r, \theta) = \sum_{j=1,\,j \neq k}^{i} \exp\!\left(-\frac{d_{kj}}{\lambda_g}\right)$$
  - Controlled by the dimensionless ratio $R_0/(V\tau) = 1/G$ (reciprocal of Douady & Couder's $G$) and $\alpha$: an **inward-directed radial potential barrier** ($\partial U_g/\partial r|_{r=R_0} > 0$) arrests primordium 5 at $\alpha = 0$ (**tetramerous 4-petal whorl**) and shifts the 3rd primordium inward at $\alpha = 2.0$ so primordium 6 arrests instead (**pentamerous 5-petal star whorl**, used in the bouquet).
- **Exposed `PARAMS`:** `R0 = 20.0`, `Vtau = 6.0` ($R_0/(V\tau) = 3.33$), `lambdaIni = 10.0`, `lambdaG = 10.0`, `alpha = 2.0`, `maxPrimordia = 10`, `angleSamples = 720`.

---

### 6. Hibiscus (*Hibiscus trionum*) — `js/morpho/lugo2023.js`

- **Primary Reference:** Lugo, C. A., Airoldi, C., Chen, C., Crosby, A. J., & Glover, B. J. (2023). *Journal of the Royal Society Interface*, 20(203), 20230001.
- **Physical Model:** The adaxial petal epidermis of *Hibiscus trionum* splits into a smooth creamy-white distal zone and a deep-purple basal zone whose elongated epidermal cells develop quasi-periodic cuticular nano-ridges via morphoelastic bilayer buckling ($\mathbb{F} = \mathbb{A}\mathbb{G}$), acting as an iridescent diffraction grating.
- **Governing Equations:**
  - Bilayer wrinkling onset scaling laws for an upper cuticle film (thickness $h$, modulus $E_f$) bound to a compliant cuticular substrate ($E_s$, stiffness mismatch $R = E_f/E_s$; Eqs. 1.1–1.2):
    $$\lambda_c = \gamma_1 h R^{1/3}, \qquad \varepsilon_c = \gamma_2 R^{-2/3}$$
    With $\gamma_1 = 2\pi / 3^{1/3} \approx 4.356$, $\gamma_2 = \frac{1}{4} 3^{2/3} \approx 0.520$, $h = 112\text{ nm}$, and $R = 20$, the model yields $\lambda_c \approx 1324\text{ nm}$ and post-buckling amplitude $A \approx 532\text{ nm}$ (closely matching empirical *H. trionum* means of $1315 \pm 327\text{ nm}$ and $506 \pm 142\text{ nm}$).
  - Turgor-bulged cell curvature delays buckling onset ($\varepsilon_c^{\mathrm{eff}} > \varepsilon_c$) and introduces **geometrical wavelength dispersion** across curved cells (Eq. 2.5):
    $$\lambda_n^2 = \lambda^2 + (\Delta g_n)^2 + A^2\left(\Delta t_{x,n}^2 + \Delta t_{y,n}^2\right) + 2A\left(\Delta t_{x,n} - \lambda\Delta t_{y,n}\right)$$
  - Physical optical diffraction implemented as a custom GLSL fragment shader (`HIBISCUS_VERTEX_SHADER` / `HIBISCUS_FRAGMENT_SHADER`) over the basal purple domain ($u < 0.44$):
    $$m\lambda_{\mathrm{opt}} = \lambda_c\left(\sin\theta_i + \sin\theta_r\right), \qquad m \in \{1, 2, 3\}$$
- **Exposed `PARAMS`:** `hNm = 112.0`, `R = 20.0`, `gamma1 = 4.356`, `gamma2 = 0.52`, `compressiveStrain = 0.22` (animated smoothly across $[0.09, 0.30]$ in the bouquet), `turgorCurvature = 0.32`, `numPetals = 5`, `purpleDomainEnd = 0.44`.

---

### 7. Sunflower (*Helianthus annuus*) — `js/morpho/vogel1979.js`

- **Primary Reference:** Vogel, H. (1979). *Mathematical Biosciences*, 44, 179–189; synthesized with Douady & Couder (1996), Pennybacker & Newell (2013), and Swinton et al. (2016).
- **Physical & Geometric Model:** Constant-area seed packing combined with largest-gap angular filling generates the unique **cyclotron primary spiral**, producing crisp, non-logarithmic Fibonacci parastichy arcs $(21, 34)$ and $(34, 55)$ across a softly domed capitulum surrounded by Fibonacci ray florets and involucral bracts.
- **Governing Equations:**
  - Golden divergence angle ($g = (\sqrt{5} - 1)/2$, $g^2 = (3 - \sqrt{5})/2 \approx 0.381966$):
    $$\alpha = 2\pi g^2 = \pi(3 - \sqrt{5}) \approx 2.399963\text{ rad} \; (137.508^\circ)$$
  - Constant-area cyclotron primary spiral (Eq. 2, with $a = c/\sqrt{\alpha}$ in $r(\varphi) = a\sqrt{\varphi}$):
    $$\theta_n = n \cdot \alpha, \qquad r_n = c\sqrt{n}, \qquad n = 1, \dots, N$$
  - Constant nearest-neighbor minimum distance (Eq. 6, independent of $n$):
    $$\beta = \frac{1.073}{g^2} \approx 2.809, \qquad d_m = \sqrt{\beta}\,a \approx 1.677\,a$$
  - Fibonacci parastichy $F_n$ lifecycle transitions (Vogel Table 1) and Douady & Couder rim growth parameter (Eq. 1996):
    $$k'_n = 0.178 F_{n-1}^2, \qquad k_n = 0.178 F_{n-1} F_n, \qquad G_{\mathrm{rim}} = \frac{1}{2}\ln\!\left(\frac{N}{N - 1}\right)$$
  - Parabolic dome profile $y_n = H_{\mathrm{dome}}(1 - 0.88\rho_n^2) - 0.04\rho_n^4$ ($\rho_n = r_n / R_{\mathrm{disk}}$) with analytical surface normals, maturation color gradient (dark olive-espresso center $\to$ warm cacao $\to$ golden-ochre pollen rim), **34 Fibonacci ray petals** ($F_9$) arranged in two alternating rings, and **21 green involucral bracts** ($F_8$).
- **Exposed `PARAMS`:** `numFlorets = 380`, `goldenAngle = Math.PI * (3 - Math.sqrt(5))`, `c = 0.052`, `domeHeight = 0.24`, `floretRadius = 0.044`, `angleNoiseRad = 0.0`, `numRayPetals = 34`, `rayLength = 0.94`, `rayMaxHalfWidth = 0.145`, `rayArchHeight = 0.14`, `numInvolucreBracts = 21`.

---

## References (APA 7)

Ben Amar, M., Müller, M. M., & Trejo, M. (2012). Petal shapes of sympetalous flowers: The interplay between growth, geometry and elasticity. *New Journal of Physics*, *14*(8), 085014. https://doi.org/10.1088/1367-2630/14/8/085014

Douady, S., & Couder, Y. (1996). Phyllotaxis as a dynamical self organizing process Part I: The spiral modes resulting from time-periodic iterations. *Journal of Theoretical Biology*, *178*(3), 255–274. https://doi.org/10.1006/jtbi.1996.0024

Goriely, A., & Moulton, D. (2011). Morphoelasticity: A theory of elastic growth. In *Mathematical Institute Lecture Notes* (Ch. 6, pp. 153–175). University of Oxford.

Huang, C., Wang, Z., Quinn, D., Suresh, S., & Hsia, K. J. (2018). Differential growth and shape formation in plant organs. *Proceedings of the National Academy of Sciences*, *115*(49), 12359–12364. https://doi.org/10.1073/pnas.1811296115

Kitazawa, M. S., & Fujimoto, K. (2015). A dynamical phyllotaxis model to determine floral organ number. *PLOS Computational Biology*, *11*(5), e1004145. https://doi.org/10.1371/journal.pcbi.1004145

Liang, H., & Mahadevan, L. (2011). Growth, geometry, and mechanics of a blooming lily. *Proceedings of the National Academy of Sciences*, *108*(14), 5516–5521. https://doi.org/10.1073/pnas.1007808108

Liu, H., Li, M., & Liu, D. (2025). *Morphoelastic ribbons: Differential growth-induced curvature and torsion* [Manuscript]. Huazhong University of Science and Technology & Southern University of Science and Technology.

Lugo, C. A., Airoldi, C., Chen, C., Crosby, A. J., & Glover, B. J. (2023). Morphoelastic modelling of pattern development in the petal epidermal cell cuticle. *Journal of the Royal Society Interface*, *20*(203), 20230001. https://doi.org/10.1098/rsif.2023.0001

Pennybacker, M., & Newell, A. C. (2013). Phyllotaxis, pushed pattern-forming fronts, and optimal packing. *Physical Review Letters*, *110*(24), 248104. https://doi.org/10.1103/PhysRevLett.110.248104

Swinton, J., Ochu, E., & The MSI Turing's Sunflower Consortium. (2016). Novel Fibonacci and non-Fibonacci structure in the sunflower: Results of a citizen science experiment. *Royal Society Open Science*, *3*(5), 160091. https://doi.org/10.1098/rsos.160091

Vogel, H. (1979). A better way to construct the sunflower head. *Mathematical Biosciences*, *44*(3–4), 179–189. https://doi.org/10.1016/0025-5564(79)90080-4
