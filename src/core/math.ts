/** Petits outils mathématiques sans état. */

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

/*
 * Le langage ne fixe pas les derniers chiffres de Math.sin, Math.exp, Math.hypot… : ils changent d'un navigateur
 * à l'autre, et un match diverge au bout de quelques secondes. Les versions ci-dessous n'utilisent que + − × ÷ et
 * la racine carrée, dont le résultat est imposé : même graine, même match sur tous les appareils.
 * (Méthode et coefficients classiques de la bibliothèque fdlibm.)
 */

/** Longueur d'un vecteur (2 ou 3 dimensions). */
export const hyp = (x: number, y: number, z = 0): number =>
  Math.sqrt(x * x + y * y + z * z);

// π/2 en deux morceaux : le premier n'a que 33 bits, son produit par un petit entier est exact
const HALF_PI_HI = 1.57079632673412561417;
const HALF_PI_LO = 6.07710050650619224932e-11;

/** Sinus sur [−π/4, π/4]. */
function sinKernel(x: number): number {
  const z = x * x;
  return (
    x +
    x *
      z *
      (-1.66666666666666324348e-1 +
        z *
          (8.33333333332248946124e-3 +
            z *
              (-1.98412698298579493134e-4 +
                z *
                  (2.75573137070700676789e-6 +
                    z *
                      (-2.50507602534068634195e-8 +
                        z * 1.58969099521155010221e-10)))))
  );
}

/** Cosinus sur [−π/4, π/4]. */
function cosKernel(x: number): number {
  const z = x * x;
  return (
    1 -
    (z / 2 -
      z *
        z *
        (4.16666666666666019037e-2 +
          z *
            (-1.38888888888741095749e-3 +
              z *
                (2.48015872894767294178e-5 +
                  z *
                    (-2.75573143513906633035e-7 +
                      z *
                        (2.0875723212981748279e-9 +
                          z * -1.13596475577881948265e-11))))))
  );
}

/** Sinus de x + quarts × π/2. */
function wave(x: number, quarters: number): number {
  const n = Math.round(x / (HALF_PI_HI + HALF_PI_LO));
  const r = x - n * HALF_PI_HI - n * HALF_PI_LO;
  const q = (((n + quarters) % 4) + 4) % 4;
  const v = q % 2 === 0 ? sinKernel(r) : cosKernel(r);
  return q < 2 ? v : -v;
}

export const sin = (x: number): number => wave(x, 0);
export const cos = (x: number): number => wave(x, 1);

/** Arc tangente de x ≥ 0. */
function atan(x: number): number {
  let base = 0;
  let t = x;
  if (x > 2.4375) {
    base = Math.PI / 2;
    t = -1 / x;
  } else if (x > 1.1875) {
    base = 0.982793723247329;
    t = (x - 1.5) / (1 + 1.5 * x);
  } else if (x > 0.6875) {
    base = Math.PI / 4;
    t = (x - 1) / (x + 1);
  } else if (x > 0.4375) {
    base = 0.4636476090008061;
    t = (2 * x - 1) / (2 + x);
  }
  const z = t * t;
  const w = z * z;
  const odd =
    z *
    (3.33333333333329318027e-1 +
      w *
        (1.42857142725034663711e-1 +
          w *
            (9.09088713343650656196e-2 +
              w *
                (6.66107313738753120669e-2 +
                  w *
                    (4.97687799461593236017e-2 +
                      w * 1.62858201153657823623e-2)))));
  const even =
    w *
    (-1.99999999998764832476e-1 +
      w *
        (-1.1111110405462355788e-1 +
          w *
            (-7.69187620504482999495e-2 +
              w *
                (-5.83357013379057348645e-2 + w * -3.6531572744216915527e-2))));
  return base + (t - t * (odd + even));
}

export function atan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 1 / x > 0 ? y : 1 / y > 0 ? Math.PI : -Math.PI;
  const a = x === 0 ? Math.PI / 2 : atan(Math.abs(y / x));
  const half = x < 0 ? Math.PI - a : a;
  return y < 0 || (y === 0 && 1 / y < 0) ? -half : half;
}

const LN2_HI = 6.9314718036912381649e-1;
const LN2_LO = 1.90821492927058770002e-10;

/** Exponentielle (pour |x| < 700). */
export function exp(x: number): number {
  const k = Math.round(x / (LN2_HI + LN2_LO));
  const hi = x - k * LN2_HI;
  const lo = k * LN2_LO;
  const r = hi - lo;
  const z = r * r;
  const c =
    r -
    z *
      (1.66666666666666019037e-1 +
        z *
          (-2.77777777770155933842e-3 +
            z *
              (6.61375632143793436117e-5 +
                z *
                  (-1.6533902205465251539e-6 +
                    z * 4.13813679705723846039e-8))));
  let v = 1 - (lo - (r * c) / (2 - c) - hi);
  for (let i = Math.abs(k); i > 0; i--) v *= k > 0 ? 2 : 0.5;
  return v;
}

/** Logarithme népérien (x > 0). */
export function ln(x: number): number {
  let k = 0;
  let m = x;
  for (; m > Math.SQRT2; k++) m /= 2;
  for (; m < Math.SQRT1_2; k--) m *= 2;
  const f = m - 1;
  const s = f / (2 + f);
  const z = s * s;
  const half = (f * f) / 2;
  const r =
    z *
    (6.66666666666673513e-1 +
      z *
        (3.999999999940941908e-1 +
          z *
            (2.857142874366239149e-1 +
              z *
                (2.222219843214978396e-1 +
                  z *
                    (1.818357216161805012e-1 +
                      z *
                        (1.531383769920937332e-1 +
                          z * 1.479819860511658591e-1))))));
  return k * LN2_HI - (half - (s * (half + r) + k * LN2_LO) - f);
}

/** Distance du point P au segment [A, B]. */
export function segDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return hyp(px - (ax + t * dx), py - (ay + t * dy));
}

/** Convertit "#rrggbb" en [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Couleur invalide : ${hex}`);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Distance euclidienne entre deux couleurs dans l'espace RGB (0 à ~441). */
export function colorDist(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return hyp(r1 - r2, g1 - g2, b1 - b2);
}
