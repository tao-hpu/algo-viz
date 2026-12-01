import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlgoShell, Landing } from '../components/AlgoShell'
import { zeta, theta, li, primesUpTo, countUpTo } from '../lib/zeta'
import { ZEROS } from '../lib/zetaZeros'

/* ────────────────────────────────────────────────────────────
   黎曼猜想 · 质数的误差、ζ 的零点、两者之间的那条公式

   全页要说清的一件事：**质数分布的误差有多大，由 ζ 的零点站在哪决定**。
   零点的实部是 1/2，误差就是 √x 的量级；哪怕有一个零点偏到 0.75，
   误差就会涨到 x^0.75。黎曼猜想说的就是「全都在 1/2 上」。

   页面里的数都是当场算的：
   · 面板一：π(x) 由 10⁷ 以内的埃氏筛数出来，li(x) 用级数算；
   · 面板二：ζ(σ+it) 用 Euler–Maclaurin 求和逐点算，零点是曲线自己穿过原点，
     「最近距离」由黄金分割搜索在每个局部极小处细化得到；
   · 面板三、四：用 src/lib/zetaZeros.ts 的 1000 个零点（离线算好、与 Odlyzko 表对过）。
   页面不是证明，也不是验证：t ≤ 80 的曲线、1000 个零点都只是有限的样本。
   ──────────────────────────────────────────────────────────── */

const RED = '#d6452c'
const MOSS = '#4a6b52'
const GRID = '#e4ded1'
const FAINT = '#9a968a'
const SOFT = '#c2bbab'

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
/** 小数写成 3.2×10⁻¹³ 这种形式。 */
function sci(v: number, d = 1): string {
  if (v === 0) return '0'
  const e = Math.floor(Math.log10(Math.abs(v)))
  if (e >= -2 && e < 5) return v.toFixed(Math.max(0, d + 1 - e))
  let m = v / 10 ** e
  let ee = e
  if (Math.abs(+m.toFixed(d)) >= 10) {
    m /= 10
    ee += 1
  }
  return `${m.toFixed(d)}×10${String(ee).split('').map((c) => SUP[c]).join('')}`
}
const int = (v: number) => Math.round(v).toLocaleString('en-US')

// 质数表只筛一次：10⁷ 以内 664579 个，约 25 ms。
let PRIMES: Int32Array | null = null
const primes = () => (PRIMES ??= primesUpTo(10_000_000))

/* ═══════════ 面板一 · π(x) 和 li(x) 差多少 ═══════════ */

const SCHOENFELD_X0 = 2657
const band = (x: number) => (Math.sqrt(x) * Math.log(x)) / (8 * Math.PI)

function PrimePanel() {
  const [lx, setLx] = useState(4)
  const X = 10 ** lx
  const P = primes()

  const W = 340
  const H = 250
  const L = 44
  const B = 26
  const pw = W - L - 10
  const ph = H - B - 12

  const left = useMemo(() => {
    const ymax = li(X) * 1.06
    const sx = (x: number) => L + (x / X) * pw
    const sy = (y: number) => 12 + ph - (y / ymax) * ph
    // π(x) 的阶梯：x 不大时逐个质数画，大了就取样（像素里已经分不出台阶）。
    let pi = `M${sx(0)} ${sy(0)}`
    if (X <= 4000) {
      let c = 0
      for (const p of P) {
        if (p > X) break
        pi += `H${sx(p).toFixed(1)}V${sy(++c).toFixed(1)}`
      }
      pi += `H${sx(X).toFixed(1)}`
    } else {
      for (let i = 1; i <= 600; i++) {
        const x = (X * i) / 600
        pi += `L${sx(x).toFixed(1)} ${sy(countUpTo(P, x)).toFixed(1)}`
      }
    }
    let liP = ''
    let xl = ''
    for (let i = 0; i <= 300; i++) {
      const x = 2 + ((X - 2) * i) / 300
      liP += `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(li(x)).toFixed(1)}`
      xl += `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(x / Math.log(x)).toFixed(1)}`
    }
    return { pi, liP, xl, ymax, sx, sy }
  }, [X, P])

  const right = useMemo(() => {
    const x0 = 10
    const lx0 = Math.log10(x0)
    const sx = (x: number) => L + ((Math.log10(x) - lx0) / (lx - lx0)) * pw
    const xs: number[] = []
    for (let i = 0; i <= 700; i++) xs.push(10 ** (lx0 + ((lx - lx0) * i) / 700))
    const err = xs.map((x) => li(x) - countUpTo(P, x))
    const ymax = Math.max(band(X), ...err.map(Math.abs)) * 1.12
    const sy = (y: number) => 12 + ph / 2 - (y / ymax) * (ph / 2)
    const e = err.map((v, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)} ${sy(v).toFixed(1)}`).join('')
    // 界线只在 x ≥ 2657 画实线；更小的 x 上 Schoenfeld 的常数不保证成立。
    const proven = xs.filter((x) => x >= SCHOENFELD_X0)
    let bandPath = ''
    if (proven.length > 1) {
      const top = proven.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(band(x)).toFixed(1)}`).join('')
      const bot = [...proven].reverse().map((x) => `L${sx(x).toFixed(1)} ${sy(-band(x)).toFixed(1)}`).join('')
      bandPath = top + bot + 'Z'
    }
    const early = xs.filter((x) => x <= SCHOENFELD_X0)
    const dashTop = early.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(band(x)).toFixed(1)}`).join('')
    const dashBot = early.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(-band(x)).toFixed(1)}`).join('')
    // 整段里误差最多吃掉界线的几成（只看 x ≥ 2657）。
    let worst = 0
    xs.forEach((x, i) => {
      if (x >= SCHOENFELD_X0) worst = Math.max(worst, Math.abs(err[i]) / band(x))
    })
    const ticks: number[] = []
    for (let k = 1; k <= Math.floor(lx); k++) ticks.push(k)
    return { e, bandPath, dashTop, dashBot, sx, sy, ymax, worst, ticks }
  }, [X, lx, P])

  const piX = countUpTo(P, X)
  const liX = li(X)

  return (
    <div className="lab">
      <div className="lab-panels">
        <div className="lab-panel" style={{ flex: '1 1 320px' }}>
          <h4>数出来的 π(x)，和两条估计</h4>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="质数计数函数与对数积分的对比">
            <g stroke={GRID} strokeWidth={0.6}>
              {[0.25, 0.5, 0.75, 1].map((f) => (
                <line key={f} x1={L} x2={L + pw} y1={left.sy(left.ymax * f / 1.06)} y2={left.sy(left.ymax * f / 1.06)} />
              ))}
            </g>
            <line x1={L} x2={L + pw} y1={12 + ph} y2={12 + ph} stroke="#d9d2c4" />
            <line x1={L} x2={L} y1={12} y2={12 + ph} stroke="#d9d2c4" />
            <path d={left.xl} fill="none" stroke={MOSS} strokeWidth={1.4} strokeDasharray="4 3" />
            <path d={left.liP} fill="none" stroke={SOFT} strokeWidth={3} />
            <path d={left.pi} fill="none" stroke={RED} strokeWidth={1.5} />
            <text x={L} y={H - 8} fontSize={10.5} fill={FAINT}>0</text>
            <text x={L + pw} y={H - 8} fontSize={10.5} fill={FAINT} textAnchor="end" fontFamily="var(--font-mono)">x = {int(X)}</text>
            <text x={L - 4} y={left.sy(liX) + 4} fontSize={10} fill={FAINT} textAnchor="end" fontFamily="var(--font-mono)">{int(liX)}</text>
          </svg>
          <div className="legend">
            <span><i style={{ background: RED }} />π(x)：≤ x 的质数个数</span>
            <span><i style={{ background: SOFT }} />li(x)</span>
            <span><i style={{ background: 'transparent', borderTop: `2px dashed ${MOSS}`, height: 0 }} />x / ln x</span>
          </div>
        </div>

        <div className="lab-panel" style={{ flex: '1 1 320px' }}>
          <h4>放大误差：li(x) − π(x)，横轴取对数</h4>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="li(x) 与 π(x) 之差，以及 √x ln x / 8π 的界线">
            {right.bandPath && <path d={right.bandPath} fill="rgba(74,107,82,0.13)" stroke={MOSS} strokeWidth={1} />}
            <path d={right.dashTop} fill="none" stroke={MOSS} strokeWidth={1} strokeDasharray="2 3" opacity={0.6} />
            <path d={right.dashBot} fill="none" stroke={MOSS} strokeWidth={1} strokeDasharray="2 3" opacity={0.6} />
            <line x1={L} x2={L + pw} y1={right.sy(0)} y2={right.sy(0)} stroke="#d9d2c4" />
            <path d={right.e} fill="none" stroke={RED} strokeWidth={1.4} />
            {right.ticks.map((k) => (
              <g key={k}>
                <line x1={right.sx(10 ** k)} x2={right.sx(10 ** k)} y1={12 + ph} y2={16 + ph} stroke={FAINT} />
                <text x={right.sx(10 ** k)} y={H - 8} fontSize={10} fill={FAINT} textAnchor="middle">10{SUP[String(k)]}</text>
              </g>
            ))}
            <text x={L - 4} y={right.sy(right.ymax / 1.12) + 4} fontSize={10} fill={FAINT} textAnchor="end" fontFamily="var(--font-mono)">+{int(right.ymax / 1.12)}</text>
            <text x={L - 4} y={right.sy(-right.ymax / 1.12) + 4} fontSize={10} fill={FAINT} textAnchor="end" fontFamily="var(--font-mono)">−{int(right.ymax / 1.12)}</text>
          </svg>
          <div className="legend">
            <span><i style={{ background: RED }} />li(x) − π(x)</span>
            <span><i style={{ background: 'rgba(74,107,82,0.25)', border: `1px solid ${MOSS}` }} />± √x · ln x / 8π（x ≥ 2657）</span>
          </div>
        </div>
      </div>

      <div className="controls">
        <div className="control" style={{ flex: '1 1 260px' }}>
          <label htmlFor="rx">
            看到 x = <b>{int(X)}</b>
          </label>
          <input id="rx" type="range" min={2} max={7} step={0.01} value={lx} onChange={(e) => setLx(+e.target.value)} />
        </div>
      </div>

      <div className="readout">
        <div className="item"><span className="lbl">π(x)</span><span className="val">{int(piX)}</span></div>
        <div className="item"><span className="lbl">li(x)</span><span className="val">{liX.toFixed(1)}</span></div>
        <div className="item"><span className="lbl">x / ln x 差了</span><span className="val">{int(piX - X / Math.log(X))}</span></div>
        <div className="item"><span className="lbl">li(x) 差了</span><span className="val">{(liX - piX).toFixed(1)}</span></div>
        <div className="item"><span className="lbl">√x ln x / 8π</span><span className="val">{band(X).toFixed(1)}</span></div>
        {X >= SCHOENFELD_X0 && (
          <div className="item"><span className="lbl">误差最多用掉界线的</span><span className="val">{(right.worst * 100).toFixed(0)}%</span></div>
        )}
      </div>
    </div>
  )
}

/* ═══════════ 面板二 · 沿一条竖线走，看 ζ 落在哪 ═══════════ */

const T_OPTIONS = [30, 50, 80]
const DT = 0.02

/** 在 [a, b] 上用黄金分割找 |ζ(σ+it)| 的最小值。 */
function refineMin(sig: number, a: number, b: number): { t: number; v: number } {
  const g = (Math.sqrt(5) - 1) / 2
  const f = (t: number) => Math.hypot(...zeta(sig, t))
  let c = b - g * (b - a)
  let d = a + g * (b - a)
  let fc = f(c)
  let fd = f(d)
  for (let i = 0; i < 60; i++) {
    if (fc < fd) {
      b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c)
    } else {
      a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d)
    }
  }
  const t = (a + b) / 2
  return { t, v: f(t) }
}

function ZetaPanel() {
  const [sig, setSig] = useState(0.5)
  const [T, setT] = useState(50)
  const [t, setTc] = useState(14.1)
  const [zoom, setZoom] = useState(false)
  const [playing, setPlaying] = useState(false)

  const curve = useMemo(() => {
    const n = Math.round(T / DT)
    const re = new Float64Array(n + 1)
    const im = new Float64Array(n + 1)
    const mag = new Float64Array(n + 1)
    for (let i = 0; i <= n; i++) {
      const [a, b] = zeta(sig, i * DT)
      re[i] = a
      im[i] = b
      mag[i] = Math.hypot(a, b)
    }
    // 每个局部极小处细化一次，得到曲线离原点最近的真实距离。
    const mins: { t: number; v: number }[] = []
    for (let i = 1; i < n; i++) {
      if (mag[i] < mag[i - 1] && mag[i] <= mag[i + 1] && i * DT > 5) {
        mins.push(refineMin(sig, (i - 1) * DT, (i + 1) * DT))
      }
    }
    // 全景视野：以 1 为中心（σ 增大时 ζ 趋于 1），半径取曲线最远点再按 0.5 取整，拖滑块时不会每帧抖动。
    let far = 0
    for (let i = 0; i <= n; i++) far = Math.max(far, Math.abs(re[i] - 1), Math.abs(im[i]))
    const R = Math.ceil((far * 1.06) / 0.5) * 0.5
    return { n, re, im, mag, mins, R }
  }, [sig, T])

  // 播放：沿竖线往上走，大约 8 秒走完。
  const raf = useRef(0)
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setTc((v) => Math.min(T, v + (T / 8) * dt))
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, T])
  useEffect(() => {
    if (t > T) setTc(T)
    else if (playing && t >= T) setPlaying(false)
  }, [T, t, playing])

  const hits = curve.mins.filter((m) => m.v < 1e-6)
  const closest = curve.mins.reduce((m, c) => (c.v < m.v ? c : m), { t: 0, v: Infinity })
  const zerosBelow = ZEROS.filter((g) => g <= T)
  const ci = Math.min(curve.n, Math.round(t / DT))
  const [zr, zi] = zeta(sig, t)

  /* 复平面 */
  const S = 330
  const R = curve.R
  const view = zoom ? { x0: -0.45, x1: 0.45, y0: -0.45, y1: 0.45 } : { x0: 1 - R, x1: 1 + R, y0: -R, y1: R }
  const px = (x: number) => ((x - view.x0) / (view.x1 - view.x0)) * S
  const py = (y: number) => S - ((y - view.y0) / (view.y1 - view.y0)) * S
  const pathTo = (from: number, to: number) => {
    let d = ''
    const stride = zoom ? 1 : 2
    for (let i = from; i <= to; i += stride) d += `${i === from ? 'M' : 'L'}${px(curve.re[i]).toFixed(1)} ${py(curve.im[i]).toFixed(1)}`
    return d
  }
  const walked = useMemo(() => pathTo(0, ci), [curve, ci, zoom])
  const whole = useMemo(() => pathTo(0, curve.n), [curve, zoom])

  /* 临界带 */
  const SW = 120
  const SH = 330
  const bx = (s: number) => 14 + s * (SW - 28)
  const by = (tt: number) => SH - 14 - (tt / T) * (SH - 28)

  /* |ζ| 随 t */
  const LW = 680
  const LH = 150
  const LL = 30
  const lymax = 4
  const lx = (tt: number) => LL + (tt / T) * (LW - LL - 10)
  const ly = (v: number) => 10 + (LH - 30) * (1 - Math.min(v, lymax) / lymax)
  const magPath = useMemo(() => {
    let d = ''
    for (let i = 0; i <= curve.n; i += 2) d += `${i ? 'L' : 'M'}${lx(i * DT).toFixed(1)} ${ly(curve.mag[i]).toFixed(1)}`
    return d
  }, [curve])

  return (
    <div className="lab">
      <div className="controls" style={{ marginTop: 0, marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <div className="seg" role="tablist" aria-label="竖线走多高">
          {T_OPTIONS.map((v) => (
            <button key={v} className={v === T ? 'on' : ''} onClick={() => setT(v)}>t ≤ {v}</button>
          ))}
        </div>
        <div className="seg" role="tablist" aria-label="复平面视野">
          <button className={!zoom ? 'on' : ''} onClick={() => setZoom(false)}>全景</button>
          <button className={zoom ? 'on' : ''} onClick={() => setZoom(true)}>放大原点</button>
        </div>
      </div>

      <div className="lab-panels">
        <div className="lab-panel" style={{ flex: '0 0 140px' }}>
          <h4>临界带</h4>
          <svg viewBox={`0 0 ${SW} ${SH}`} style={{ maxWidth: 120, display: 'block', margin: '0 auto' }} role="img" aria-label="临界带、当前竖线与已知零点">
            <rect x={bx(0)} y={by(T)} width={bx(1) - bx(0)} height={by(0) - by(T)} fill="#f0ece1" stroke={GRID} />
            <line x1={bx(0.5)} x2={bx(0.5)} y1={by(0)} y2={by(T)} stroke={MOSS} strokeDasharray="3 3" />
            {zerosBelow.map((g) => (
              <circle key={g} cx={bx(0.5)} cy={by(g)} r={3} fill={MOSS} />
            ))}
            <line x1={bx(sig)} x2={bx(sig)} y1={by(0)} y2={by(T)} stroke={RED} strokeWidth={1.6} />
            <circle cx={bx(sig)} cy={by(t)} r={4} fill={RED} />
            <text x={bx(0)} y={SH - 2} fontSize={10} fill={FAINT} textAnchor="middle">0</text>
            <text x={bx(0.5)} y={SH - 2} fontSize={10} fill={MOSS} textAnchor="middle">½</text>
            <text x={bx(1)} y={SH - 2} fontSize={10} fill={FAINT} textAnchor="middle">1</text>
            <text x={bx(1) + 2} y={by(T) + 4} fontSize={10} fill={FAINT}>{T}</text>
          </svg>
        </div>

        <div className="lab-panel" style={{ flex: '1 1 300px' }}>
          <h4>ζ(σ + it) 在复平面上走出的路</h4>
          <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="ζ 沿竖线取值在复平面上的轨迹">
            <defs>
              <clipPath id="zclip"><rect x={0} y={0} width={S} height={S} /></clipPath>
            </defs>
            <line x1={0} x2={S} y1={py(0)} y2={py(0)} stroke={GRID} />
            <line x1={px(0)} x2={px(0)} y1={0} y2={S} stroke={GRID} />
            <g clipPath="url(#zclip)">
              <path d={whole} fill="none" stroke={RED} strokeWidth={0.8} opacity={0.18} />
              <path d={walked} fill="none" stroke={RED} strokeWidth={1.6} />
              <circle cx={px(zr)} cy={py(zi)} r={4.5} fill={RED} />
            </g>
            <circle cx={px(0)} cy={py(0)} r={5} fill="none" stroke={MOSS} strokeWidth={1.6} />
            <text x={px(0) + 8} y={py(0) - 8} fontSize={11} fill={MOSS}>0</text>
            <text x={8} y={S - 8} fontSize={10.5} fill={FAINT}>
              {zoom ? '视野：原点 ±0.45' : `横轴实部 ${String(1 - R).replace('-', '−')}…${1 + R}，纵轴虚部 ±${R}`}
            </text>
          </svg>
        </div>
      </div>

      <div className="lab-panel" style={{ marginTop: 12 }}>
        <h4>|ζ(σ + it)|：离原点多远。绿色刻度是已知零点的高度</h4>
        <svg viewBox={`0 0 ${LW} ${LH}`} role="img" aria-label="ζ 的模长随 t 变化">
          <line x1={LL} x2={LW - 10} y1={ly(0)} y2={ly(0)} stroke="#d9d2c4" />
          {[1, 2, 3].map((v) => (
            <g key={v}>
              <line x1={LL} x2={LW - 10} y1={ly(v)} y2={ly(v)} stroke={GRID} strokeWidth={0.6} />
              <text x={LL - 6} y={ly(v) + 4} fontSize={10} fill={FAINT} textAnchor="end">{v}</text>
            </g>
          ))}
          {zerosBelow.map((g) => (
            <line key={g} x1={lx(g)} x2={lx(g)} y1={ly(0)} y2={ly(0) + 8} stroke={MOSS} strokeWidth={1.6} />
          ))}
          <path d={magPath} fill="none" stroke={RED} strokeWidth={1.3} />
          <line x1={lx(t)} x2={lx(t)} y1={10} y2={ly(0)} stroke={RED} strokeDasharray="3 3" opacity={0.6} />
          <text x={LL} y={LH - 4} fontSize={10} fill={FAINT}>t = 0</text>
          <text x={LW - 10} y={LH - 4} fontSize={10} fill={FAINT} textAnchor="end">t = {T}</text>
        </svg>
      </div>

      <div className="controls">
        <div className="control" style={{ flex: '1 1 220px' }}>
          <label htmlFor="zs">竖线位置 σ <b>{sig.toFixed(2)}</b></label>
          <input id="zs" type="range" min={0.05} max={0.95} step={0.01} value={sig} onChange={(e) => setSig(+e.target.value)} />
        </div>
        <div className="control" style={{ flex: '1 1 220px' }}>
          <label htmlFor="zt">走到 t <b>{t.toFixed(2)}</b></label>
          <input id="zt" type="range" min={0} max={T} step={0.01} value={t} onChange={(e) => { setPlaying(false); setTc(+e.target.value) }} />
        </div>
        <button className="btn primary" onClick={() => { if (t >= T) setTc(0); setPlaying((p) => !p) }}>
          {playing ? '暂停' : '沿竖线走'}
        </button>
        <button className="btn" onClick={() => setSig(0.5)} disabled={sig === 0.5}>回到 σ = ½</button>
      </div>

      <div className="readout">
        <div className="item"><span className="lbl">ζ({sig.toFixed(2)} + {t.toFixed(2)}i)</span><span className="val">{zr.toFixed(3)} {zi < 0 ? '−' : '+'} {Math.abs(zi).toFixed(3)}i</span></div>
        <div className="item"><span className="lbl">t ≤ {T} 的已知零点</span><span className="val">{zerosBelow.length} 个</span></div>
        <div className="item"><span className="lbl">曲线穿过原点</span><span className="val">{hits.length} 次</span></div>
        <div className="item">
          <span className="lbl">离原点最近（t = {closest.t.toFixed(4)}）</span>
          <span className="val">{Number.isFinite(closest.v) ? sci(closest.v) : '—'}</span>
        </div>
      </div>
    </div>
  )
}

/* ═══════════ 面板三 · 用零点把质数阶梯拼回来 ═══════════ */

const X_OPTIONS = [20, 50, 100]
const N_PRESETS = [0, 1, 10, 100, 1000]

/** ψ(x) 的真实阶梯：每个质数幂 pᵏ 处跳 ln p。 */
function psiJumps(X: number): { x: number; h: number }[] {
  const out: { x: number; h: number }[] = []
  for (const p of primes()) {
    if (p > X) break
    for (let q = p; q <= X; q *= p) out.push({ x: q, h: Math.log(p) })
  }
  return out.sort((a, b) => a.x - b.x)
}

/** 第 k 对零点 ρ, ρ̄ 合起来贡献的 −2 Re(x^ρ / ρ)。 */
function wave(g: number, x: number, beta = 0.5): number {
  const lx = Math.log(x)
  const r = Math.pow(x, beta)
  return (-2 * r * (beta * Math.cos(g * lx) + g * Math.sin(g * lx))) / (beta * beta + g * g)
}

function ExplicitPanel() {
  const [X, setX] = useState(50)
  const [N, setN] = useState(10)

  const W = 680
  const H = 300
  const L = 36
  const M = 1500
  const sx = (x: number) => L + ((x - 1) / (X - 1)) * (W - L - 10)
  const ymax = X * 1.08
  const sy = (y: number) => 10 + (H - 34) * (1 - y / ymax)

  const jumps = useMemo(() => psiJumps(X), [X])
  const truePath = useMemo(() => {
    let d = `M${sx(1)} ${sy(0)}`
    let acc = 0
    for (const j of jumps) {
      acc += j.h
      d += `H${sx(j.x).toFixed(1)}V${sy(acc).toFixed(1)}`
    }
    return d + `H${sx(X).toFixed(1)}`
  }, [jumps, X])

  const approx = useMemo(() => {
    const xs: number[] = []
    const ys: number[] = []
    const base = Math.log(2 * Math.PI)
    for (let i = 0; i <= M; i++) {
      const x = 1.05 + ((X - 1.05) * i) / M
      let y = x - base - 0.5 * Math.log(1 - 1 / (x * x))
      // 内层循环只剩 cos/sin：ln x 与 √x 对每个样本点只算一次。
      const lx = Math.log(x)
      const r = Math.sqrt(x)
      for (let k = 0; k < N; k++) {
        const g = ZEROS[k]
        y -= (2 * r * (0.5 * Math.cos(g * lx) + g * Math.sin(g * lx))) / (0.25 + g * g)
      }
      xs.push(x)
      ys.push(y)
    }
    // 与真阶梯的平均差。样本点（起点 1.05）里只有终点 X 是整数，而 20/50/100 都不是质数幂，不会落在跳点上，所以直接取右极限。
    let j = 0
    let acc = 0
    let err = 0
    for (let i = 0; i <= M; i++) {
      while (j < jumps.length && jumps[j].x <= xs[i]) acc += jumps[j++].h
      err += Math.abs(ys[i] - acc)
    }
    const d = ys.map((y, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)} ${sy(Math.max(-ymax * 0.1, Math.min(ymax, y))).toFixed(1)}`).join('')
    return { d, err: err / (M + 1) }
  }, [X, N, jumps])

  /* 最后加进来的那一对零点自己的波 */
  const WH = 130
  const g = N > 0 ? ZEROS[N - 1] : 0
  const waveView = useMemo(() => {
    if (!N) return null
    const amp = (beta: number, x: number) => (2 * Math.pow(x, beta)) / Math.hypot(beta, g)
    const ymaxW = amp(0.75, X) * 1.1
    const wy = (y: number) => WH / 2 - (y / ymaxW) * (WH / 2 - 8)
    let d = ''
    let up = ''
    let dn = ''
    let up75 = ''
    let dn75 = ''
    for (let i = 0; i <= M; i++) {
      const x = 1.05 + ((X - 1.05) * i) / M
      const c = i ? 'L' : 'M'
      const xx = sx(x).toFixed(1)
      d += `${c}${xx} ${wy(wave(g, x)).toFixed(1)}`
      if (i % 5 === 0) {
        const cc = i ? 'L' : 'M'
        up += `${cc}${xx} ${wy(amp(0.5, x)).toFixed(1)}`
        dn += `${cc}${xx} ${wy(-amp(0.5, x)).toFixed(1)}`
        up75 += `${cc}${xx} ${wy(amp(0.75, x)).toFixed(1)}`
        dn75 += `${cc}${xx} ${wy(-amp(0.75, x)).toFixed(1)}`
      }
    }
    // 振荡圈数 ≈ γ·ln X / 2π。圈数多到像素放不下时，折线会混叠出假图案，改画成包络之间的色块。
    const dense = (g * Math.log(X)) / (2 * Math.PI) > 120
    const fill = up + dn.replace(/^M/, 'L').split('L').filter(Boolean).reverse().map((q) => 'L' + q).join('') + 'Z'
    return { d, up, dn, up75, dn75, dense, fill, ratio: amp(0.75, X) / amp(0.5, X) }
  }, [N, g, X])

  const ticks = X === 20 ? [5, 10, 15, 20] : X === 50 ? [10, 20, 30, 40, 50] : [20, 40, 60, 80, 100]

  return (
    <div className="lab">
      <div className="controls" style={{ marginTop: 0, marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <div className="seg" role="tablist" aria-label="横轴范围">
          {X_OPTIONS.map((v) => (
            <button key={v} className={v === X ? 'on' : ''} onClick={() => setX(v)}>x ≤ {v}</button>
          ))}
        </div>
        <div className="seg" role="tablist" aria-label="零点个数快捷键">
          {N_PRESETS.map((v) => (
            <button key={v} className={v === N ? 'on' : ''} onClick={() => setN(v)}>{v} 个</button>
          ))}
        </div>
      </div>

      <div className="lab-panel">
        <h4>真实的阶梯 ψ(x)，和用前 {N} 个零点拼出来的曲线</h4>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="切比雪夫函数与显式公式的近似">
          <defs><clipPath id="eclip"><rect x={L} y={0} width={W - L} height={H - 24} /></clipPath></defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={sx(v)} x2={sx(v)} y1={10} y2={H - 24} stroke={GRID} strokeWidth={0.6} />
              <text x={sx(v)} y={H - 8} fontSize={10} fill={FAINT} textAnchor="middle">{v}</text>
              <text x={L - 6} y={sy(v) + 4} fontSize={10} fill={FAINT} textAnchor="end">{v}</text>
            </g>
          ))}
          <line x1={L} x2={W - 10} y1={sy(0)} y2={sy(0)} stroke="#d9d2c4" />
          <g clipPath="url(#eclip)">
            <path d={truePath} fill="none" stroke={MOSS} strokeWidth={2.4} opacity={0.55} />
            <path d={approx.d} fill="none" stroke={RED} strokeWidth={1.3} />
          </g>
        </svg>
        <div className="legend">
          <span><i style={{ background: MOSS, opacity: 0.6 }} />ψ(x)：每遇到质数幂 pᵏ 就往上跳 ln p</span>
          <span><i style={{ background: RED }} />x − Σ x^ρ/ρ − ln 2π − ½ ln(1 − x⁻²)，求和只取前 {N} 对零点</span>
        </div>
      </div>

      <div className="lab-panel" style={{ marginTop: 12 }}>
        <h4>{N ? `第 ${N} 个零点（γ = ${g.toFixed(4)}）单独贡献的波` : '还没有加零点'}</h4>
        <svg viewBox={`0 0 ${W} ${WH}`} role="img" aria-label="单个零点贡献的振荡项及其包络">
          <line x1={L} x2={W - 10} y1={WH / 2} y2={WH / 2} stroke="#d9d2c4" />
          {waveView && (
            <>
              <path d={waveView.up75} fill="none" stroke={FAINT} strokeDasharray="4 3" />
              <path d={waveView.dn75} fill="none" stroke={FAINT} strokeDasharray="4 3" />
              <path d={waveView.up} fill="none" stroke={MOSS} strokeWidth={1.2} />
              <path d={waveView.dn} fill="none" stroke={MOSS} strokeWidth={1.2} />
              {waveView.dense
                ? <path d={waveView.fill} fill="rgba(214,69,44,0.3)" stroke="none" />
                : <path d={waveView.d} fill="none" stroke={RED} strokeWidth={1.2} />}
            </>
          )}
        </svg>
        <div className="legend">
          <span><i style={{ background: RED }} />这一对零点的波{waveView?.dense ? '（振荡太密，画成色块）' : ''}</span>
          <span><i style={{ background: MOSS }} />包络 ±2x^½/|ρ|（实部 ½，它真实的位置）</span>
          <span><i style={{ background: 'transparent', borderTop: `2px dashed ${FAINT}`, height: 0 }} />假如实部偏到 0.75：±2x^0.75/|ρ|</span>
        </div>
      </div>

      <div className="controls">
        <div className="control" style={{ flex: '1 1 300px' }}>
          <label htmlFor="en">零点个数 <b>{N}</b></label>
          <input id="en" type="range" min={0} max={ZEROS.length} step={1} value={N} onChange={(e) => setN(+e.target.value)} />
        </div>
      </div>

      <div className="readout">
        <div className="item"><span className="lbl">零点个数</span><span className="val">{N}</span></div>
        <div className="item"><span className="lbl">最高的 γ</span><span className="val">{N ? g.toFixed(3) : '—'}</span></div>
        <div className="item"><span className="lbl">与真阶梯的平均差</span><span className="val">{approx.err.toFixed(3)}</span></div>
        {waveView && (
          <div className="item"><span className="lbl">x = {X} 处 0.75 包络 / ½ 包络</span><span className="val">{waveView.ratio.toFixed(2)} 倍</span></div>
        )}
      </div>
    </div>
  )
}

/* ═══════════ 面板四 · 零点之间的间距 ═══════════ */

// 归一化间距的两条参照曲线。
const gue = (s: number) => (32 / (Math.PI * Math.PI)) * s * s * Math.exp((-4 * s * s) / Math.PI) // Wigner 猜测式，β = 2
const poisson = (s: number) => Math.exp(-s)

/** 可复现的伪随机数（mulberry32）。 */
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function SpacingPanel() {
  const [K, setK] = useState(1000)
  const [src, setSrc] = useState<'zeros' | 'random'>('zeros')

  const data = useMemo(() => {
    let sp: number[]
    if (src === 'zeros') {
      // 展开：用平均计数 θ(t)/π + 1 把零点换到「平均间距 = 1」的刻度上。
      const u = ZEROS.slice(0, K).map((g) => theta(g) / Math.PI + 1)
      sp = u.slice(1).map((v, i) => v - u[i])
    } else {
      const r = rng(20261128)
      const u = Array.from({ length: K }, () => r() * K).sort((a, b) => a - b)
      sp = u.slice(1).map((v, i) => v - u[i])
    }
    const mean = sp.reduce((a, b) => a + b, 0) / sp.length
    sp = sp.map((v) => v / mean)
    const BW = K >= 500 ? 0.1 : 0.2
    const nb = Math.round(3 / BW)
    const hist = new Array(nb).fill(0)
    for (const s of sp) if (s < 3) hist[Math.floor(s / BW)]++
    const dens = hist.map((c) => c / (sp.length * BW))
    const small = sp.filter((s) => s < 0.25).length / sp.length
    return { dens, BW, small, n: sp.length }
  }, [K, src])

  const W = 680
  const H = 260
  const L = 36
  const ymax = 1.15
  const sx = (s: number) => L + (s / 3) * (W - L - 10)
  const sy = (v: number) => 10 + (H - 34) * (1 - v / ymax)
  const curve = (f: (s: number) => number) => {
    let d = ''
    for (let i = 0; i <= 300; i++) {
      const s = (3 * i) / 300
      d += `${i ? 'L' : 'M'}${sx(s).toFixed(1)} ${sy(f(s)).toFixed(1)}`
    }
    return d
  }
  // ∫₀^0.25 的理论值：泊松 1 − e^(−1/4)；GUE 曲线数值积分。
  let gueSmall = 0
  for (let i = 0; i < 1000; i++) gueSmall += gue((i + 0.5) * 0.00025) * 0.00025

  return (
    <div className="lab">
      <div className="controls" style={{ marginTop: 0, marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <div className="seg" role="tablist" aria-label="数据来源">
          <button className={src === 'zeros' ? 'on' : ''} onClick={() => setSrc('zeros')}>ζ 的零点</button>
          <button className={src === 'random' ? 'on' : ''} onClick={() => setSrc('random')}>同样多个随机撒的点</button>
        </div>
        <div className="seg" role="tablist" aria-label="样本个数">
          {[100, 1000].map((v) => (
            <button key={v} className={v === K ? 'on' : ''} onClick={() => setK(v)}>{v} 个</button>
          ))}
        </div>
      </div>

      <div className="lab-panel">
        <h4>相邻两点的间距（已归一到平均间距 = 1）</h4>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="零点间距直方图与两条理论曲线">
          {[0, 0.5, 1, 1.5, 2, 2.5, 3].map((s) => (
            <text key={s} x={sx(s)} y={H - 8} fontSize={10} fill={FAINT} textAnchor="middle">{s}</text>
          ))}
          <line x1={L} x2={W - 10} y1={sy(0)} y2={sy(0)} stroke="#d9d2c4" />
          {data.dens.map((v, i) => (
            <rect
              key={i}
              x={sx(i * data.BW) + 1}
              y={sy(Math.min(v, ymax))}
              width={sx(data.BW) - sx(0) - 2}
              height={sy(0) - sy(Math.min(v, ymax))}
              fill={src === 'zeros' ? 'rgba(214,69,44,0.35)' : 'rgba(154,150,138,0.45)'}
            />
          ))}
          <path d={curve(poisson)} fill="none" stroke={FAINT} strokeWidth={1.6} strokeDasharray="5 3" />
          <path d={curve(gue)} fill="none" stroke={MOSS} strokeWidth={2} />
        </svg>
        <div className="legend">
          <span><i style={{ background: src === 'zeros' ? 'rgba(214,69,44,0.5)' : 'rgba(154,150,138,0.6)' }} />{src === 'zeros' ? `前 ${K} 个零点` : `${K} 个均匀随机点`}</span>
          <span><i style={{ background: MOSS }} />随机厄米矩阵的特征值间距（GUE）</span>
          <span><i style={{ background: 'transparent', borderTop: `2px dashed ${FAINT}`, height: 0 }} />互不相干的随机点（泊松）</span>
        </div>
      </div>

      <div className="readout">
        <div className="item"><span className="lbl">间距个数</span><span className="val">{data.n}</span></div>
        <div className="item"><span className="lbl">间距 &lt; 0.25 的占比</span><span className="val">{(data.small * 100).toFixed(1)}%</span></div>
        <div className="item"><span className="lbl">GUE 预测</span><span className="val">{(gueSmall * 100).toFixed(1)}%</span></div>
        <div className="item"><span className="lbl">泊松预测</span><span className="val">{((1 - Math.exp(-0.25)) * 100).toFixed(1)}%</span></div>
      </div>
    </div>
  )
}

/* ═══════════ 面板五 · 零点密度指数：一条只往下走的数轴 ═══════════ */

function DensityBar() {
  const W = 680
  const H = 120
  const lo = 1.9
  const hi = 2.5
  const sx = (v: number) => 30 + ((v - lo) / (hi - lo)) * (W - 60)
  const marks = [
    { v: 12 / 5, label: '12/5 = 2.400', who: 'Huxley 1972', color: FAINT, y: 30 },
    { v: 30 / 13, label: '30/13 ≈ 2.308', who: 'Guth–Maynard 2024', color: RED, y: 30 },
    { v: 2, label: '2', who: '密度假设', color: MOSS, y: 30 },
  ]
  return (
    <div className="lab">
      <div className="lab-panel">
        <h4>N(σ, T) ≤ T^(A·(1−σ)+ε) 里的 A：越小，偏离 ½ 的零点被压得越少</h4>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="零点密度指数的历史进展">
          <line x1={sx(lo)} x2={sx(hi)} y1={70} y2={70} stroke="#d9d2c4" strokeWidth={2} />
          <line x1={sx(30 / 13)} x2={sx(12 / 5)} y1={70} y2={70} stroke={RED} strokeWidth={4} />
          {marks.map((m) => (
            <g key={m.who}>
              <circle cx={sx(m.v)} cy={70} r={6} fill={m.color} />
              <text x={sx(m.v)} y={m.y + 14} fontSize={12} fill={m.color} textAnchor="middle" fontFamily="var(--font-mono)">{m.label}</text>
              <text x={sx(m.v)} y={100} fontSize={11.5} fill={m.color} textAnchor="middle">{m.who}</text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}

/* ═══════════ 页面 ═══════════ */

export function Riemann() {
  return (
    <AlgoShell
      slug="riemann"
      lede={
        <>
          质数越往后越稀，但稀得很有规律：x 以内大约有 li(x) 个。问题是这个「大约」差多少。
          1859 年黎曼在一篇不到十页的论文里指出，误差由一个函数 ζ 的零点决定，
          并顺手写下一句「很可能所有零点的实部都是 ½」。这句话就是<span className="k">黎曼猜想</span>。
          此后 167 年没有人证明它；2026 年 11 月出现了一份经计算机核验的证明，但还没有人能读懂它（见第五节）。
        </>
      }
    >
      <h2>一 · 为什么在乎：质数计数的误差</h2>
      <p>
        记 π(x) 为不超过 x 的质数个数。高斯和勒让德在 1800 年前后从质数表里看出，π(x) 跟着
        x / ln x 走；更准的是对数积分 <span className="k">li(x) = ∫ dt / ln t</span>。
        1896 年 Hadamard 与 de la Vallée Poussin 证明了两者之比趋于 1（质数定理）。
        但比值趋于 1 只说明误差比 x 小，没说小多少。
      </p>

      <PrimePanel />

      <p>
        把滑块拖到 10⁷：x / ln x 差了四万多，li(x) 只差三百多。右图把误差放大来看，
        红线一直贴在绿色带子里面。这条带子的宽度是 <span className="k">√x · ln x / 8π</span>，
        比 x 小得多，大致是 x 的一半次方。
      </p>
      <ul>
        <li>
          <strong>黎曼猜想等价于</strong>：对所有足够大的 x，误差 |π(x) − li(x)| 不超过 √x · ln x 的某个常数倍（von Koch 1901）。
          在猜想成立的前提下，Schoenfeld 1976 把常数定到 1/8π，适用于 x ≥ 2657。
        </li>
        <li>
          图上这一段（x ≤ 10⁷）不用等猜想：在 x ≤ 1.1×10²⁶ 范围内，这条带子已经无条件证明成立（Johnston 2021，
          依据 Platt 与 Trudgian 对零点的验证）。猜想管的是 10²⁶ 之后一直到无穷。
        </li>
        <li>
          图上 li(x) 始终比 π(x) 大，看起来像一条规律，其实不是。Littlewood 1914 证明两者的大小关系会翻转无穷多次，
          只是第一次翻转在 1.4×10³¹⁶ 以下的某处（目前已知的上界），远超任何能算到的范围。在数论里，算到 10⁷ 的「一直如此」说明不了什么。
        </li>
      </ul>

      <h2>二 · ζ 和它的零点</h2>
      <p>
        当 σ &gt; 1 时，ζ(s) 就是一个无穷级数：<span className="k">ζ(s) = 1 + 1/2ˢ + 1/3ˢ + …</span>，其中 s = σ + it 是复数。
        每一项 n⁻ˢ 可以画成平面上的一根箭头：长度 n^(−σ) 由 σ 决定，方向转过 −t · ln n 由 t 决定
        （转圈这一步就是<Link to="/a/unit-circle">单位圆页</Link>的 cos 与 sin）。
        Euler 1737 年证明它等于对所有质数 p 的乘积 ∏ 1/(1 − p⁻ˢ)，ζ 和质数的关系从这里来。
      </p>
      <p>
        σ ≤ 1 时这个级数不收敛，但 ζ 可以唯一地光滑延拓过去，下图用的 Euler–Maclaurin 求和算的就是延拓之后的值。
        延拓后的 ζ 在 −2、−4、−6… 处为 0，这些叫平凡零点。其余的零点都落在 <strong>0 &lt; σ &lt; 1 的临界带</strong>里，
        而且关于 σ = ½ 左右对称（函数方程），关于实轴上下对称。
        <strong>黎曼猜想：临界带里的零点全部在 σ = ½ 这条竖线上。</strong>
      </p>
      <p>
        下面这个面板把一条竖线 σ + it 上的 ζ 值画成复平面上的一条路。t 从 0 往上走，ζ 的值在平面上打转；
        路每穿过一次原点，就是遇到一个零点。
      </p>

      <ZetaPanel />

      <p>
        σ = ½ 时，曲线在左侧那些绿点的高度上一次次穿过原点，「放大原点」能看到它是正面穿过，不是擦边；
        读数里离原点的距离在 10⁻¹⁵ 左右，这已经到了双精度浮点数的分辨极限。
        把 σ 挪到 0.45 或 0.55，曲线还在原点附近转，但每次都绕开了一段，最近距离变成 10⁻² 量级。
        挪到 0.3 或 0.8，它离原点更远。
      </p>
      <p>
        这只是 t ≤ 80 的一小段。实际已经核对过的范围大得多：Platt 与 Trudgian 2021 年用区间算术严格验证，
        高度 3×10¹² 以下的 12.36 万亿个零点全部在 σ = ½ 上。数到这么多也不算证明，原因和上一节 li(x) 翻转的例子一样。
      </p>

      <h2>三 · 零点怎么决定质数：显式公式</h2>
      <p>
        黎曼论文里最核心的一步，是把质数计数写成一个精确的等式：主项 x，减去每个零点 ρ 贡献的一项 x^ρ/ρ。
        为了公式干净，这里用 π(x) 的一个加权版本 <span className="k">ψ(x)</span>：每遇到质数 p 或者它的幂 pᵏ，就往上跳 ln p。
        它和 π(x) 携带同样的信息（von Mangoldt 1895 证明了这个公式）。
      </p>

      <ExplicitPanel />

      <p>
        0 个零点时只剩一条光滑的斜线，它就是质数定理说的平均趋势。每加一对零点，就叠上一条频率为 γ、
        振幅约 2√x / |ρ| 的波。加到 100 个，曲线已经在 2、3、4、5、7、8、9、11… 处出现台阶；加到 1000 个，
        台阶基本拼齐了，只在每个跳点附近留下一点来回的振荡（傅里叶级数逼近跳变时都会这样）。
      </p>
      <p>
        下方那条单独的波说明了为什么零点的位置要紧。x^ρ 的大小是 x 的 Re ρ 次方：零点在 ½ 上，波的振幅按 √x 涨；
        如果有一个零点的实部是 0.75，它那一项会按 x^0.75 涨，虚线包络在 x = 100 处已经是实线的三倍多，x 越大差得越多。
        <strong>误差能不能压在 √x 量级，取决于有没有任何一个零点偏离 ½。</strong>这就是第一节那条绿带子和第二节那条竖线之间的联系。
      </p>

      <h2>四 · 零点之间：它们彼此排斥</h2>
      <p>
        1972 年 Montgomery 在研究零点间距时得到一个公式，在普林斯顿的茶歇上被 Dyson 认出来：
        它和随机厄米矩阵（GUE）特征值的间距分布是同一个。Odlyzko 从 1987 年起陆续算了高处的大批零点，后来一直算到第 10²⁰ 个附近，
        间距分布与 GUE 曲线吻合得很好。
      </p>

      <SpacingPanel />

      <p>
        切到「随机撒的点」，直方图会贴着泊松那条虚线，间距接近 0 的点很多；切回零点，左端几乎是空的：
        两个零点很少挨得很近。前 1000 个零点的高度还很低，和 GUE 曲线有偏差是正常的，
        越往高处吻合得越好。这个对应关系（配对关联猜想）本身也没有被证明，它提示零点也许是某个算子的特征值，
        但目前还没有人找到这个算子。
      </p>

      <h2>五 · 现在推进到哪</h2>
      <p>
        直到 2026 年之前，直接证明「全部在 ½ 上」一直做不到，于是研究分成两条路：证明尽可能多的零点在线上，
        以及证明偏离 ½ 的零点尽可能少。
      </p>
      <ul>
        <li><strong>线上有多少</strong>：Hardy 1914 证明线上有无穷多个零点；Selberg 1942 证明占正比例；Levinson 1974 推到 1/3 以上；
          Conrey 1989 推到 2/5 以上；Pratt、Robles、Zaharescu 与 Zeindler 2020 推到 5/12 以上（约 41.7%）。</li>
        <li><strong>线外有多少</strong>：记 N(σ, T) 为实部 ≥ σ、高度 ≤ T 的零点个数，它的上界是 T^(A·(1−σ))。
          A 越小，线外的零点越少。Huxley 1972 得到 A = 12/5，此后五十年没有改进。</li>
      </ul>

      <DensityBar />

      <p>
        2024 年 5 月，<strong>Larry Guth 与 James Maynard</strong> 把 A 从 12/5 降到 30/13（arXiv:2405.20552，后发表于 Annals of Mathematics）。
        他们的工具是关于狄利克雷多项式「取大值的次数」的新估计，这正是 Huxley 以来卡住的地方。
        推论之一是短区间里的质数定理：此前只能保证长度 x^(7/12) 的区间里质数个数符合预期，现在缩到 x^(17/30)。
      </p>
      <p>
        要说清楚这一步离证明还有多远：A = 2 是「密度假设」，比黎曼猜想弱得多，它只说线外零点很少，不说没有；
        而 30/13 距离 2 还有一段。黎曼猜想要的是 σ &gt; ½ 时 N(σ, T) = 0，这不是把 A 继续调小就能得到的。
        Guth–Maynard 的意义在于，它说明 12/5 不是一堵墙，和挂谷猜想里 2000 年那个 5/2 + 10⁻¹⁰ 的改进类似。
      </p>
      <p>
        2026 年 11 月 20 日，Anthropic 的数论学家 <strong>Levent Alpöge</strong> 发布了一份与 Claude 合作约六周完成的证明，
        声称同时证明了黎曼猜想和狄利克雷 L 函数的广义黎曼猜想。证明不是论文，是 Lean 写的形式化证明：
        最初约 1700 万行，11 月 25 日发布的精简版约 30 万行。Lean FRO 与 Mathlib 次日表示对其正确性有充分信心；
        被证明的命题直接引用 Mathlib 里早就有、由人写好的黎曼猜想定义，所以不存在「偷换了题目」的问题。
      </p>
      <ul>
        <li><strong>已经确认的</strong>：计算机核验通过，几位独立的数学家复核了导出文件和主定理的陈述。</li>
        <li><strong>还没有的</strong>：一份人能读完的完整论述，以及期刊审稿。Daniel Litt 的概括是：极可能正确，但还没有人理解它。
          Tao 的初步看法是它动用了朗兰兹纲领近几十年的大量成果。</li>
        <li><strong>有争议的</strong>：一些数学家认为，一个没有人能为之负责、也没有人理解的证明，还不能算数学界意义上的解决。
          这是对「证明是什么」的分歧，不是对代码能否通过检查的分歧。</li>
      </ul>
      <p>
        对这一页来说，如果这份证明最终被接受，面板一那条绿色带子就从「猜想成立时」变成了无条件成立，
        所有零点都站在 ½ 上，不只是面板三、四里那 1000 个已验证的。
        它回答的是「误差有多大」，不是一条算出下一个质数的公式。
      </p>

      <Landing>
        黎曼猜想是克雷研究所 2000 年列出的七个千禧年问题之一，奖金一百万美元。
        数论里大量结论以「假设黎曼猜想成立」为前提，如果 2026 年的证明最终被接受，这些结论会一起成立。
        它也落到计算上：在广义黎曼猜想下，Miller 素性检验只需试 2(ln n)² 以内的底数就能确定 n 是不是质数（Bach 1990），
        这是一个确定性的多项式时间算法。2002 年 AKS 算法不依赖任何猜想做到了多项式时间，但实际使用时仍然慢得多。
      </Landing>
    </AlgoShell>
  )
}
