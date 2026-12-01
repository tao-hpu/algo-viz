import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlgoShell, Landing } from '../components/AlgoShell'
import { primesUpTo, countUpTo } from '../lib/zeta'

/* ────────────────────────────────────────────────────────────
   质数螺旋 · 旋臂是 2π 的，空出来的臂才是质数的

   全页要说清的一件事：把整数 n 放到极坐标 (r = n, θ = n 弧度)，
   画面里的旋臂**所有整数都有**，来自 2π 的有理逼近（44/7、710/113），
   跟质数无关。质数做的只是两件事：
   · 空出和模数有公因子的那些臂（同余）；
   · 在剩下的臂上分得一样多（狄利克雷定理），分得多匀由 L 函数零点决定，
     这就接上了黎曼猜想页。

   页面里的数都是当场算的：
   · 2π 的连分数和渐近分数用双精度现场展开（前 7 项可靠）；
   · 质数由 1.42×10⁶ 以内的埃氏筛数出（主图视野最大 10⁶，方框对角要到 √2 倍）；
   · 各余数类里的质数个数逐个数，不用公式估。

   主图用 canvas 不用 SVG：视野拉到 10⁶ 时要画一百四十万个点，SVG 节点扛不住。
   ──────────────────────────────────────────────────────────── */

const RED = '#d6452c'
const MOSS = '#4a6b52'
const INK = '#2a2a28'
const FAINT = '#9a968a'
const SOFT = '#c9c2b2'
const GRID = '#e4ded1'
const TAU = 2 * Math.PI

const R_MAX = 1_000_000
const N_MAX = Math.ceil(R_MAX * Math.SQRT2) + 2

let PRIMES: Int32Array | null = null
let IS_PRIME: Uint8Array | null = null
const primes = () => (PRIMES ??= primesUpTo(N_MAX))
function isPrimeTable(): Uint8Array {
  if (IS_PRIME) return IS_PRIME
  const t = new Uint8Array(N_MAX + 1)
  for (const p of primes()) t[p] = 1
  return (IS_PRIME = t)
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b]
  return a
}
function phi(q: number): number {
  let c = 0
  for (let a = 1; a <= q; a++) if (gcd(a, q) === 1) c++
  return c
}

const int = (v: number) => Math.round(v).toLocaleString('en-US')
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
function sci(v: number, d = 1): string {
  const e = Math.floor(Math.log10(Math.abs(v)))
  if (e >= -2 && e < 4) return v.toFixed(Math.max(0, d + 2 - e))
  const m = v / 10 ** e
  return `${m.toFixed(d)}×10${String(e).split('').map((c) => SUP[c]).join('')}`
}

/** 2π 的连分数与渐近分数 p/q（q 步走 q 弧度 ≈ 转 p 圈）。 */
function convergents(n = 7) {
  const terms: number[] = []
  let v = TAU
  for (let i = 0; i < n; i++) {
    const a = Math.floor(v)
    terms.push(a)
    v = 1 / (v - a)
  }
  // 递推：q_k = a_k q_{k-1} + q_{k-2}。分子分母互换一下：q/p ≈ 2π。
  const out: { num: number; den: number }[] = []
  let [n1, n0] = [1, 0]
  let [d1, d0] = [0, 1]
  for (const a of terms) {
    const nn = a * n1 + n0
    const dd = a * d1 + d0
    out.push({ num: nn, den: dd })
    ;[n0, n1] = [n1, nn]
    ;[d0, d1] = [d1, dd]
  }
  return { terms, out }
}

/* ═══════════ 面板一 · 主图：n 放到 (n, n 弧度) ═══════════ */

type Show = 'all' | 'primes'
const MODS = [0, 6, 44, 710] as const

const VIEWS = [
  { name: '螺线', r: 30 },
  { name: '6 臂', r: 150 },
  { name: '44 臂', r: 4000 },
  { name: '710 臂', r: 220_000 },
  { name: '百万', r: 1_000_000 },
]

function SpiralPanel() {
  const [lr, setLr] = useState(Math.log10(150))
  const [show, setShow] = useState<Show>('all')
  const [mod, setMod] = useState<number>(0)
  const ref = useRef<HTMLCanvasElement>(null)
  // 密集模式的两张计数表随画布尺寸复用，不在每次拖动时新开几十 MB。
  const bufs = useRef<{ size: number; hot: Float32Array; cold: Float32Array } | null>(null)
  const R = Math.round(10 ** lr)
  const N = Math.min(N_MAX, Math.ceil(R * Math.SQRT2))

  const S = 560
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const D = Math.round(S * dpr)
    if (cv.width !== D) {
      cv.width = D
      cv.height = D
    }
    const ctx = cv.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#f3efe4'
    ctx.fillRect(0, 0, D, D)

    const isP = isPrimeTable()
    const k = D / 2 / R
    const C = D / 2
    const pick = (n: number) => show === 'all' || isP[n] === 1
    const count = show === 'all' ? N : countUpTo(primes(), N)
    const colorOf = (n: number) => (mod === 0 ? INK : gcd(n, mod) === 1 ? RED : SOFT)

    if (count < 25_000) {
      // 点少：画圆点，半径随点数缩，靠近原点几十个点也看得清。
      const rad = Math.max(0.9, Math.min(5, (S * 0.13) / Math.sqrt(count))) * dpr
      for (let n = 1; n <= N; n++) {
        if (!pick(n)) continue
        const x = C + k * n * Math.cos(n)
        const y = C - k * n * Math.sin(n)
        if (x < -rad || y < -rad || x > D + rad || y > D + rad) continue
        ctx.fillStyle = colorOf(n)
        ctx.beginPath()
        ctx.arc(x, y, rad, 0, TAU)
        ctx.fill()
      }
      // 视野很小时把 r = θ 那条阿基米德螺线也画出来：每个整数都落在它上面。
      if (R <= 60) {
        ctx.strokeStyle = GRID
        ctx.lineWidth = dpr
        ctx.beginPath()
        for (let t = 0; t <= N; t += 0.05) {
          const x = C + k * t * Math.cos(t)
          const y = C - k * t * Math.sin(t)
          t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    } else {
      // 点多：按像素累计落点数，再把密度映射成深浅。几十万个 arc 会把拖动卡成幻灯片；
      // 直接涂实心像素又会在中心和密集处糊成一片，看不出臂。
      // 两张计数表：hot 记与模数互质的点（上色时为红），cold 记其余的点。
      if (!bufs.current || bufs.current.size !== D * D) {
        bufs.current = { size: D * D, hot: new Float32Array(D * D), cold: new Float32Array(D * D) }
      }
      const { hot, cold } = bufs.current
      hot.fill(0)
      cold.fill(0)
      // 点稀的时候一个点占 2×2 设备像素（高分屏再翻倍），否则单像素在屏上几乎看不见。
      const sp = Math.max(1, Math.round(dpr * (count < (D * D) / 12 ? 2 : 1)))
      for (let n = 1; n <= N; n++) {
        if (!pick(n)) continue
        const x0 = Math.round(C + k * n * Math.cos(n))
        const y0 = Math.round(C - k * n * Math.sin(n))
        if (x0 < 0 || y0 < 0 || x0 > D - sp || y0 > D - sp) continue
        const t = mod !== 0 && gcd(n, mod) !== 1 ? cold : hot
        for (let dy = 0; dy < sp; dy++) for (let dx = 0; dx < sp; dx++) t[(y0 + dy) * D + x0 + dx]++
      }
      const img = ctx.getImageData(0, 0, D, D)
      const px = img.data
      const rgb = (hex: string) => {
        const v = parseInt(hex.slice(1), 16)
        return [v >> 16, (v >> 8) & 0xff, v & 0xff]
      }
      const cHot = rgb(mod === 0 ? INK : RED)
      const cCold = rgb(SOFT)
      // 平均每像素的点数决定一个点该有多深：稀的时候单点就要看得见，密的时候靠叠加出层次。
      const gain = Math.min(0.9, Math.max(0.2, (D * D) / (count * sp * sp) / 4))
      for (let i = 0; i < D * D; i++) {
        const h = hot[i]
        const c = cold[i]
        if (!h && !c) continue
        const ah = 1 - Math.pow(1 - gain, h)
        const ac = (1 - Math.pow(1 - gain, c)) * (1 - ah)
        const j = i * 4
        for (let ch = 0; ch < 3; ch++) {
          px[j + ch] = px[j + ch] * (1 - ah - ac) + cHot[ch] * ah + cCold[ch] * ac
        }
      }
      ctx.putImageData(img, 0, 0)
    }
  }, [R, N, show, mod])

  const shown = show === 'all' ? N : countUpTo(primes(), N)
  const coprime = mod ? phi(mod) : 0

  return (
    <div className="lab">
      <div className="controls" style={{ marginTop: 0, marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <div className="seg" role="group" aria-label="常用视野">
          {VIEWS.map((v) => (
            <button key={v.name} className={Math.abs(Math.log10(v.r) - lr) < 0.005 ? 'on' : ''} onClick={() => setLr(Math.log10(v.r))}>
              {v.name}
            </button>
          ))}
        </div>
      </div>

      <div className="lab-panel" style={{ maxWidth: S, margin: '0 auto' }}>
        <h4>
          {show === 'all' ? '1 到 ' + int(N) + ' 的所有整数' : int(N) + ' 以内的质数'}，半径看到 {int(R)}
        </h4>
        <canvas
          ref={ref}
          style={{ width: '100%', aspectRatio: '1', display: 'block', borderRadius: 4 }}
          role="img"
          aria-label="整数 n 画在极坐标 (n, n 弧度) 上形成的螺旋图样"
        />
      </div>

      {/* 截图里最常见的误读：在「所有整数」下看到旋臂，就当成质数的规律。 */}
      <div className="step-note" style={{ maxWidth: S, margin: '12px auto 0' }}>
        {show === 'all' ? (
          <>这些臂<em>所有整数都有</em>，来自 2π ≈ 44/7、710/113 这类近似，不是质数的规律。点「只看质数」，看质数空出了哪些臂。</>
        ) : (
          <>臂本身还是 2π 的。质数做的是让一部分臂整条消失（点「模 6 / 44 / 710」看是哪些），再在剩下的臂上分得差不多一样多。</>
        )}
      </div>

      <div className="controls">
        <div className="control" style={{ flex: '1 1 280px' }}>
          <label htmlFor="ps-r">
            视野半径 <b>{int(R)}</b>
          </label>
          <input id="ps-r" type="range" min={1} max={6} step={0.005} value={lr} onChange={(e) => setLr(+e.target.value)} />
        </div>
        <div className="seg" role="group" aria-label="画哪些数">
          <button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>所有整数</button>
          <button className={show === 'primes' ? 'on' : ''} onClick={() => setShow('primes')}>只看质数</button>
        </div>
        <div className="seg" role="group" aria-label="按模数上色">
          {MODS.map((m) => (
            <button key={m} className={mod === m ? 'on' : ''} onClick={() => setMod(m)}>
              {m === 0 ? '不上色' : `模 ${m}`}
            </button>
          ))}
        </div>
      </div>

      {mod !== 0 && (
        <div className="legend">
          <span><i style={{ background: RED }} />与 {mod} 互质：{coprime} 条臂，质数只可能落在这里</span>
          <span><i style={{ background: SOFT }} />与 {mod} 有公因子：其余 {mod - coprime} 条臂</span>
        </div>
      )}

      <div className="readout">
        <div className="item">
          <span className="lbl">参与计算的数（含方框外被裁掉的）</span>
          <span className="val">{int(shown)}</span>
        </div>
        {mod !== 0 && (
          <div className="item">
            <span className="lbl">模 {mod} 互质的余数 φ({mod})</span>
            <span className="val">{coprime} / {mod}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* ═══════════ 面板二 · 2π 的渐近分数 ═══════════ */

function ConvergentPanel() {
  const { terms, out } = useMemo(() => convergents(7), [])
  const cell: React.CSSProperties = { padding: '5px 10px', textAlign: 'right', borderBottom: `1px solid ${GRID}` }
  const head: React.CSSProperties = { ...cell, color: FAINT, fontWeight: 400, fontSize: 11.5 }
  return (
    <div className="lab">
      <div className="lab-panel" style={{ flex: '1 1 100%' }}>
        <h4>2π = [{terms[0]}; {terms.slice(1).join(', ')}, …]，逐项截断得到的分数</h4>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', margin: '0 auto', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={head}>走 q 步</th>
                <th style={head}>≈ 转 p 圈</th>
                <th style={head}>q / p</th>
                <th style={head}>多转出的角度 q − 2πp（弧度）</th>
              </tr>
            </thead>
            <tbody>
              {out.map(({ num, den }) => {
                const drift = num - TAU * den
                const hl = num === 6 || num === 44 || num === 710
                return (
                  <tr key={num} style={{ color: hl ? RED : INK }}>
                    <td style={cell}>{int(num)}</td>
                    <td style={cell}>{int(den)}</td>
                    <td style={cell}>{(num / den).toFixed(7)}</td>
                    <td style={cell}>{drift > 0 ? '+' : '−'}{sci(Math.abs(drift), 2)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p style={{ fontSize: 12.5, color: FAINT, textAlign: 'center', margin: '10px 0 0' }}>
          2π = {TAU.toFixed(7)} · 红色三行就是主图里看得到的 6、44、710 条臂
        </p>
      </div>
    </div>
  )
}

/* ═══════════ 面板三 · 剩下的臂上分得一样多吗 ═══════════ */

const QS = [4, 6, 10, 44, 710]

function ShareTailPanel() {
  const [q, setQ] = useState(4)
  const [lx, setLx] = useState(5)
  const X = Math.round(10 ** lx)

  const data = useMemo(() => {
    const P = primes()
    const res: number[] = []
    for (let a = 1; a < q; a++) if (gcd(a, q) === 1) res.push(a)
    const idx = new Map(res.map((a, i) => [a, i]))
    const cnt = new Array(res.length).fill(0)
    let total = 0
    for (const p of P) {
      if (p > X) break
      const i = idx.get(p % q)
      if (i !== undefined) {
        cnt[i]++
        total++
      }
    }
    const mean = total / res.length
    let lead = 0
    for (let i = 1; i < cnt.length; i++) if (cnt[i] > cnt[lead]) lead = i
    const maxDev = Math.max(...cnt.map((c) => Math.abs(c - mean))) / mean
    return { res, cnt, mean, total, lead, maxDev }
  }, [q, X])

  const W = 620
  const H = 230
  const L = 50
  const B = 30
  const T = 16
  const pw = W - L - 10
  const ph = H - B - T
  const ymax = Math.max(...data.cnt) * 1.12
  const sy = (v: number) => T + ph - (v / ymax) * ph
  const bw = pw / data.res.length
  const showLabels = data.res.length <= 20

  return (
    <div className="lab">
      <div className="controls" style={{ marginTop: 0, marginBottom: 16, borderTop: 'none', paddingTop: 0 }}>
        <div className="seg" role="group" aria-label="模数">
          {QS.map((m) => (
            <button key={m} className={q === m ? 'on' : ''} onClick={() => setQ(m)}>模 {m}</button>
          ))}
        </div>
      </div>
      <div className="lab-panel" style={{ flex: '1 1 100%' }}>
        <h4>{int(X)} 以内的质数，按除以 {q} 的余数分组（只列与 {q} 互质的 {data.res.length} 组）</h4>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`不超过 ${X} 的质数在模 ${q} 各余数类里的个数`}>
          <line x1={L} y1={T + ph} x2={W - 10} y2={T + ph} stroke={GRID} />
          {[0.5, 1].map((f) => (
            <text key={f} x={L - 6} y={sy(ymax * f / 1.12) + 4} fontSize={10} fill={FAINT} textAnchor="end" fontFamily="var(--font-mono)">
              {int(ymax * f / 1.12)}
            </text>
          ))}
          {data.cnt.map((c, i) => (
            <g key={i}>
              <rect
                x={L + i * bw + bw * 0.14}
                y={sy(c)}
                width={Math.max(0.6, bw * 0.72)}
                height={T + ph - sy(c)}
                fill={i === data.lead ? RED : MOSS}
                opacity={i === data.lead ? 0.9 : 0.55}
              />
              {showLabels && (
                <text x={L + (i + 0.5) * bw} y={T + ph + 14} fontSize={10} fill={FAINT} textAnchor="middle" fontFamily="var(--font-mono)">
                  {data.res[i]}
                </text>
              )}
            </g>
          ))}
          <line x1={L} y1={sy(data.mean)} x2={W - 10} y2={sy(data.mean)} stroke={INK} strokeDasharray="5 4" strokeWidth={1} />
          <text x={W - 12} y={sy(data.mean) - 5} fontSize={10.5} fill={INK} textAnchor="end" fontFamily="var(--font-mono)">
            平均 {int(data.mean)}
          </text>
          {!showLabels && (
            <text x={L} y={H - 8} fontSize={10.5} fill={FAINT}>横轴是余数 a，从 1 排到 {q - 1}</text>
          )}
        </svg>
      </div>
      <div className="controls">
        <div className="control" style={{ flex: '1 1 260px' }}>
          <label htmlFor="ps-x">
            数到 x <b>{int(X)}</b>
          </label>
          <input id="ps-x" type="range" min={3} max={6.15} step={0.01} value={lx} onChange={(e) => setLx(+e.target.value)} />
        </div>
      </div>
      <div className="readout">
        <div className="item">
          <span className="lbl">质数总数（除掉 q 的因子）</span>
          <span className="val">{int(data.total)}</span>
        </div>
        <div className="item">
          <span className="lbl">领先的余数</span>
          <span className="val">{data.res[data.lead]}（{int(data.cnt[data.lead])} 个）</span>
        </div>
        <div className="item">
          <span className="lbl">离平均最远的一组差</span>
          <span className="val">{(data.maxDev * 100).toFixed(2)}%</span>
        </div>
      </div>
    </div>
  )
}

/* ═══════════ 页面 ═══════════ */

export function PrimeSpiral() {
  return (
    <AlgoShell
      slug="prime-spiral"
      lede={
        <>
          把整数 n 放到离原点 n、转角 n 弧度的位置，只留质数，会看到一组旋臂。
          常见的说法是「质数里藏着螺旋」。这一页把它拆成两件事：旋臂来自 2π 的有理逼近，所有整数都有；
          质数的贡献是空出一部分臂，并且在剩下的臂上分得一样多。后一件事分得有多匀，
          最终要回到<Link to="/a/riemann">黎曼猜想</Link>。
        </>
      }
    >
      <h2>一 · 一条规则：n 放在 (n, n)</h2>
      <p>
        极坐标 <span className="k">(r, θ) = (n, n)</span>：第 n 个数离原点 n，从正 x 轴逆时针转 n 弧度（转圈这一步见
        <Link to="/a/unit-circle">单位圆页</Link>）。1 弧度约 57.3°，每走一步转过 57° 多一点，半径加 1。
      </p>

      <SpiralPanel />

      <p>
        从「螺线」往外拖。半径 30 以内，点沿着一条阿基米德螺线 r = θ 排开，这是规则本身的形状。
        拖到一两百，点重新组织成 6 条旋臂；到几千，变成 44 条；到二十万上下，变成 710 条近乎笔直的射线。
        射线并不完全直：每走 710 步多转 6×10⁻⁵ 弧度，半径一百万时累计约 0.085 弧度，
        要到一千万量级才拧出接近一弧度的弯，那已超出这张图的范围。
      </p>
      <p>
        先停在「所有整数」看一遍，再切到「只看质数」。旋臂在切换之前就已经在了。
        <strong>旋臂不是质数造出来的</strong>，质数只是让一部分臂消失，剩下的臂更醒目。
      </p>

      <h2>二 · 臂数从哪来：2π 的有理逼近</h2>
      <p>
        6 弧度差一点就是一整圈（2π ≈ 6.283）。所以 n 和 n + 6 几乎在同一个方向上，只是往回错了 0.283 弧度。
        把 n、n+6、n+12、… 连起来是一条慢慢往回拧的臂，按 n 除以 6 的余数分成 6 条。
      </p>
      <p>
        44 步更准：44 弧度 ≈ 7 整圈，只多出 0.0177 弧度，于是半径更大时，6 条臂让位给 44 条。
        710 步几乎正好 113 圈，误差 6×10⁻⁵ 弧度，这 710 条臂要走上千步才偏出明显的角度，看起来就是直线。
        这些数不是凑出来的，是 2π 的连分数逐项截断的结果：
      </p>

      <ConvergentPanel />

      <p>
        为什么不是每个渐近分数都看得见？19/3、25/4 的连分数下一项只有 1，逼近改进得少，
        对应的臂和相邻层级的图样混在一起；44/7 后面跟着 7、710/113 后面跟着 146，
        下一项越大，这一级逼近越好，对应的臂能撑过越大的半径区间。
        同一个机制在<Link to="/a/golden-angle">黄金角页</Link>里是反着用的：黄金角的连分数全是 1，
        找不到任何一个好的有理逼近，所以向日葵的种子永远排不成直臂。
      </p>

      <h2>三 · 质数为什么只占一部分臂</h2>
      <p>
        回到主图，选「模 6」。6 条臂对应 n 除以 6 的余数 0 到 5。余数是 0、2、3、4 的数都能被 2 或 3 整除，
        除了 2 和 3 本身都不是质数，所以质数只落在余数 1 和 5 的两条臂上。
        模 44 时，与 44 互质的余数有 φ(44) = 20 个，质数只占 20 条臂，其余 24 条全空；
        模 710 时是 710 条里的 φ(710) = 280 条。φ 是欧拉函数，数的是 1 到 q 里与 q 互质的个数。
      </p>
      <p>
        这一部分也不是质数特有的：任何「不被 2 整除也不被 3 整除」的数都只落在那两条臂上。
        真正只属于质数的问题是下一个：<strong>剩下的臂上，质数是不是分得一样多？</strong>
      </p>

      <ShareTailPanel />

      <p>
        分得一样多。1837 年狄利克雷证明，只要 a 与 q 互质，余 a 的质数就有无穷多个；
        1896 年 de la Vallée Poussin 进一步证明，它们占全部质数的比例趋于 1/φ(q)。
        把 x 拖到一百多万，模 4、6、10 时每组离平均都不到百分之一；模 710 有 280 组、每组只分到几百个，离平均最远的一组差到一成上下，要数得更远才压得下去。
      </p>
      <p>
        但细看模 4：余 3 的那组几乎一直领先余 1 的那组。这叫<strong>切比雪夫偏差</strong>（1853 年他在信里提到）。
        领先会反转，第一次反转出现在 26861，之后又会翻回来；
        但在对数尺度上统计，余 3 领先的时间远多于一半（下一节给出数字）。模 6 里余 5 领先余 1，也是同一个现象。
      </p>

      <h2>四 · 和黎曼猜想的关系</h2>
      <p>
        狄利克雷的证明用的是 ζ 的推广：每个模数 q 配一族 <span className="k">L(s, χ) = Σ χ(n) / nˢ</span>，
        χ 是按余数给 n 打 ±1 或单位复数的「特征」。<Link to="/a/riemann">黎曼猜想页</Link>里 π(x) 的误差由 ζ 的零点决定；
        这里每组的个数 π(x; q, a) 偏离 li(x)/φ(q) 多少，由这些 L 函数的零点决定。
      </p>
      <ul>
        <li>
          <strong>广义黎曼猜想</strong>说：所有 L(s, χ) 的非平凡零点实部都是 ½。
          如果成立，每组的误差不超过 √x · ln x 的常数倍，跟黎曼猜想页面板一里那条带子同一个量级。
        </li>
        <li>
          切比雪夫偏差也能从零点读出来。Rubinstein 与 Sarnak 1994 年在广义黎曼猜想和一个零点线性无关假设下算出：
          模 4 时余 3 领先的对数密度约为 0.9959。偏差的来源是平方数：每个奇数的平方都余 1，
          质数的平方「占掉」了余 1 那组在显式公式里的一项。
        </li>
        <li>
          2026 年 11 月 20 日，Levent Alpöge 发布了一份与 Claude 合作完成的 Lean 形式化证明，
          声称同时证明了黎曼猜想和狄利克雷 L 函数的广义黎曼猜想。Lean FRO 与 Mathlib 次日表示对其正确性有充分信心，
          证明的命题直接引用 Mathlib 里人写的定义。但截至 2026 年 11 月，它还没有一份人能读完的完整论述，也没有经过期刊审稿。
          在此之前，无条件成立的结论（Siegel–Walfisz 定理）只覆盖 q 比 x 小得多的情形，误差也比 √x 大得多。
        </li>
      </ul>

      <h2>五 · 质数到底有没有规律</h2>
      <p>
        有，但要分两个层面说：整体看规律极强，单个看几乎没有可用的规律。
      </p>
      <p>
        <strong>已经证明的规律。</strong>疏密有公式：x 以内约有 li(x) 个质数，越往后越稀，
        x 附近随手挑一个数，是质数的概率约为 1/ln x（质数定理）。余数上分得匀：
        除以 4、6、44，每个允许的余数分到的质数一样多（狄利克雷定理，第三节的柱状图）。
        还有硬约束：2 和 3 以外的质数除以 6 只能余 1 或 5，但这一条属于同余，不是质数特有的。
      </p>
      <p>
        <strong>找不到规律的地方。</strong>给一个质数，没有简单公式直接给出下一个，只能逐个检验。
        很多统计检验里，质数像随机数：按 1/ln x 的概率抛硬币，抛出的序列和质数的统计特征相近（Cramér 模型），大部分预测都对。
        但它不是真随机，有可测的偏离：上面的切比雪夫偏差；相邻质数的末位不爱重复，
        以 1 结尾的质数后面紧跟的下一个质数也以 1 结尾的情况偏少（Lemke Oliver 与 Soundararajan，2016）。
      </p>
      <p>
        <strong>悬着的部分。</strong>上面那个「约」到底差多少，就是黎曼猜想：它成立意味着 π(x) 与 li(x) 的误差约为 √x 量级，
        也就是质数在大尺度上像随机数一样匀，不会成片扎堆或成片空缺。
        第四节提到的 2026 年形式化证明如果最终被数学界接受，回答的就是这个问题；它给出的是误差的上限，
        不是一条算出下一个质数的公式。孪生质数是否无穷多，仍未解决。
      </p>
      <p>
        回到这一页：螺旋里看得见的旋臂是 2π 和同余的；质数自己的规律，要用统计才看得见。
        质数单个难以预测，整体规律极强，这个规律精确到什么程度，就是黎曼猜想问的事。
      </p>

      <Landing>
        一张图里看到规律，先问它是谁的规律。质数螺旋里，臂是 2π 的，空出来的臂是同余的，
        只有「剩下的臂分得一样多、多得有偏差」才是质数自己的。前两件事在小学算术里就能说清；
        第三件事要用到 L 函数的零点，和黎曼猜想是同一类问题。
      </Landing>
    </AlgoShell>
  )
}
