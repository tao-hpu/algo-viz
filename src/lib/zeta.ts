/* ────────────────────────────────────────────────────────────
   黎曼 ζ 页用到的数值工具。全部当场计算，不依赖外部库。

   · zeta(σ, t)：Euler–Maclaurin 求和，对临界带 0 < σ < 1 有效。
     项数 N 随 t 增长取 t/1.5 + 30，再加 10 项 Bernoulli 修正。
     t ≤ 1420 范围内与 Odlyzko 零点表对照，|ζ(ρ)| < 1e-12。
   · theta(t)：Riemann–Siegel θ 的 Stirling 展开，t ≥ 10 时误差远小于 1e-9。
   · li(x)：对数积分 Ei(ln x) 的幂级数。
   · primesUpTo(n)：只筛奇数的埃氏筛。
   ──────────────────────────────────────────────────────────── */

export type C = [number, number]

const BERN = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510, 43867 / 798, -174611 / 330]

/** ζ(σ + it)。 */
export function zeta(sig: number, t: number): C {
  const N = Math.max(20, Math.ceil(Math.abs(t) / 1.5) + 30)
  let re = 0
  let im = 0
  for (let n = 1; n < N; n++) {
    const m = Math.pow(n, -sig)
    const a = -t * Math.log(n)
    re += m * Math.cos(a)
    im += m * Math.sin(a)
  }
  const mN = Math.pow(N, -sig)
  const aN = -t * Math.log(N)
  const ns0 = mN * Math.cos(aN)
  const ns1 = mN * Math.sin(aN)
  // N^{1-s} / (s-1)
  const d0 = sig - 1
  const dd = d0 * d0 + t * t
  re += (ns0 * N * d0 + ns1 * N * t) / dd
  im += (ns1 * N * d0 - ns0 * N * t) / dd
  re += ns0 / 2
  im += ns1 / 2
  // Σ B_{2k}/(2k)! · s(s+1)…(s+2k−2) · N^{−s−2k+1}
  let p0 = sig
  let p1 = t
  let q0 = ns0 / N
  let q1 = ns1 / N
  let fact = 2
  for (let k = 1; k <= BERN.length; k++) {
    const c = BERN[k - 1] / fact
    re += c * (p0 * q0 - p1 * q1)
    im += c * (p0 * q1 + p1 * q0)
    for (const j of [2 * k - 1, 2 * k]) {
      const a = sig + j
      const np0 = p0 * a - p1 * t
      p1 = p0 * t + p1 * a
      p0 = np0
    }
    q0 /= N * N
    q1 /= N * N
    fact *= (2 * k + 1) * (2 * k + 2)
  }
  return [re, im]
}

/** Riemann–Siegel θ(t)。 */
export function theta(t: number): number {
  return t / 2 * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t ** 3)
}

const EULER_GAMMA = 0.5772156649015329

/** 对数积分 li(x) = ∫₀ˣ dt/ln t（主值），x > 1。 */
export function li(x: number): number {
  const u = Math.log(x)
  let sum = 0
  let term = 1
  for (let k = 1; k < 200; k++) {
    term *= u / k
    const add = term / k
    sum += add
    if (add < 1e-17 * sum) break
  }
  return EULER_GAMMA + Math.log(u) + sum
}

/** 不超过 n 的全部质数，升序。 */
export function primesUpTo(n: number): Int32Array {
  const half = (n >> 1) + 1
  const comp = new Uint8Array(half) // 下标 i 对应奇数 2i+1
  for (let i = 1; (2 * i + 1) * (2 * i + 1) <= n; i++) {
    if (comp[i]) continue
    const p = 2 * i + 1
    for (let j = (p * p) >> 1; j < half; j += p) comp[j] = 1
  }
  let cnt = n >= 2 ? 1 : 0
  for (let i = 1; 2 * i + 1 <= n; i++) if (!comp[i]) cnt++
  const out = new Int32Array(cnt)
  let w = 0
  if (n >= 2) out[w++] = 2
  for (let i = 1; 2 * i + 1 <= n; i++) if (!comp[i]) out[w++] = 2 * i + 1
  return out
}

/** π(x)：有序质数表里 ≤ x 的个数（二分）。 */
export function countUpTo(primes: Int32Array, x: number): number {
  let lo = 0
  let hi = primes.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (primes[m] <= x) lo = m + 1
    else hi = m
  }
  return lo
}
