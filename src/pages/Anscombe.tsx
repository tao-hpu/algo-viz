import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlgoShell, Landing } from '../components/AlgoShell'
import { Player } from '../components/Player'
import { usePlayer } from '../lib/player'

/* ────────────────────────────────────────────────────────────
   Anscombe 四重奏 · 同一行汇总数字，四张完全不同的图
   1973 年 Frank Anscombe 造了四组各 11 个点。均值、方差、相关系数、
   回归线，连斜率检验的 t 和 P 值，四组报到两位小数都是同一行。
   点的排列方式，这些数一个都不保存。
   逐点加进去看得更清楚：前几个点时四列数字各走各的，加到第 11 个
   点，它们突然对齐。这不是巧合，是 Anscombe 挑着凑出来的。
   ──────────────────────────────────────────────────────────── */

const X = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]

interface Cloud {
  key: string
  name: string
  blurb: string
  xs: number[]
  ys: number[]
}

const CLOUDS: Cloud[] = [
  {
    key: 'I',
    name: 'I · 沿直线',
    blurb: '点大致贴着直线，残差左右散开，没有另成一条形状。回归线在这里是对数据的诚实概括。',
    xs: X,
    ys: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68],
  },
  {
    key: 'II',
    name: 'II · 一条弯弧',
    blurb: '点落在一条抛物线上，先升后降。直线是把这道弯削平之后的样子，残差左负右负、中间正，是有规律的。',
    xs: X,
    ys: [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74],
  },
  {
    key: 'III',
    name: 'III · 一个高点',
    blurb: '十个点自己排成一条更陡的直线，x = 13 那个高点把回归线整条拽偏了。删掉它，斜率和相关系数都会变。',
    xs: X,
    ys: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73],
  },
  {
    key: 'IV',
    name: 'IV · 靠一个点撑住',
    blurb: '十个点竖在 x = 8，它们之间没有任何斜率信息。整条线的斜率来自 x = 19 那一个点。拿掉它，斜率根本不存在。',
    xs: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8],
    ys: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89],
  },
]

interface Fit {
  n: number
  mx: number
  my: number
  vx: number
  vy: number
  r: number | null
  slope: number | null
  intercept: number | null
  t: number | null
  p: number | null
}

/* ── t 分布的双侧尾概率：正则化不完全贝塔函数 ──────────────── */

function betacf(a: number, b: number, x: number): number {
  const TINY = 1e-300
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < TINY) d = TINY
  d = 1 / d
  let h = d
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    c = 1 + aa / c
    if (Math.abs(d) < TINY) d = TINY
    if (Math.abs(c) < TINY) c = TINY
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    c = 1 + aa / c
    if (Math.abs(d) < TINY) d = TINY
    if (Math.abs(c) < TINY) c = TINY
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 3e-12) break
  }
  return h
}

function betai(a: number, b: number, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a
  return 1 - (bt * betacf(b, a, 1 - x)) / b
}

// Lanczos 近似，够画表用。
function lnGamma(z: number): number {
  const g = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ]
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z)
  const zz = z - 1
  let x = 0.99999999999980993
  for (let i = 0; i < g.length; i++) x += g[i] / (zz + i + 1)
  const t = zz + g.length - 0.5
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x)
}

/** 双侧 P：P(|T| ≥ |t|)，df 自由度。 */
function tTailTwoSided(t: number, df: number): number {
  if (!Number.isFinite(t) || df <= 0) return NaN
  return betai(df / 2, 0.5, df / (df + t * t))
}

/** 只用前 n 个点做一次最小二乘。x 完全没散开时斜率不存在，返回 null。 */
function fitOf(xs: number[], ys: number[], n: number): Fit {
  const mx = xs.slice(0, n).reduce((s, v) => s + v, 0) / n
  const my = ys.slice(0, n).reduce((s, v) => s + v, 0) / n
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  const base: Fit = {
    n,
    mx,
    my,
    vx: n > 1 ? sxx / (n - 1) : NaN,
    vy: n > 1 ? syy / (n - 1) : NaN,
    r: null, slope: null, intercept: null, t: null, p: null,
  }
  if (sxx < 1e-9) return base                       // IV 的前七个点全落在 x = 8
  const slope = sxy / sxx
  const intercept = my - slope * mx
  const r = syy < 1e-9 ? null : sxy / Math.sqrt(sxx * syy)
  if (n < 3) return { ...base, slope, intercept, r }
  // 斜率的标准误：残差平方和摊到 n − 2 个自由度上，再除以 x 的散开程度。
  let sse = 0
  for (let i = 0; i < n; i++) {
    const e = ys[i] - (intercept + slope * xs[i])
    sse += e * e
  }
  const se = Math.sqrt(sse / (n - 2) / sxx)
  const t = se < 1e-12 ? null : slope / se
  return { ...base, slope, intercept, r, t, p: t === null ? null : tTailTwoSided(t, n - 2) }
}

const PW = 320
const PH = 236
const PL = 34
const PR = 12
const PT = 14
const PB = 30
const XMIN = 2
const XMAX = 21
const YMIN = 2
const YMAX = 14

function toPx(x: number, y: number): [number, number] {
  return [
    PL + ((x - XMIN) / (XMAX - XMIN)) * (PW - PL - PR),
    PH - PB - ((y - YMIN) / (YMAX - YMIN)) * (PH - PT - PB),
  ]
}

const FAINT = '#9a968a'
const RULE = '#d9d2c4'
const RED = '#d6452c'
const INK = '#2a2a28'

function f2(v: number | null): string {
  return v === null || !Number.isFinite(v) ? '—' : v.toFixed(2)
}
function f1(v: number | null): string {
  return v === null || !Number.isFinite(v) ? '—' : v.toFixed(1)
}
function fp(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—'
  if (v < 0.0001) return v.toExponential(1)
  if (v < 0.01) return v.toFixed(4)
  return v.toFixed(3)
}

const ROWS: { name: string; hint: string; fmt: (f: Fit) => string; key: string }[] = [
  { key: 'mx', name: 'x̄', hint: 'x 的均值', fmt: (f) => f2(f.mx) },
  { key: 'my', name: 'ȳ', hint: 'y 的均值', fmt: (f) => f2(f.my) },
  { key: 'vx', name: 's²ₓ', hint: 'x 的方差', fmt: (f) => f2(f.vx) },
  // y 的方差在第三位上就有原始数据的舍入，报到两位会显出 4.13 / 4.12 的假差别。
  { key: 'vy', name: 's²ᵧ', hint: 'y 的方差', fmt: (f) => f1(f.vy) },
  { key: 'r', name: 'r', hint: '相关系数', fmt: (f) => f2(f.r) },
  { key: 'slope', name: '斜率', hint: '回归线的斜率', fmt: (f) => f2(f.slope) },
  { key: 'inter', name: '截距', hint: '回归线的截距', fmt: (f) => f2(f.intercept) },
  { key: 't', name: 't', hint: '斜率检验的 t 值', fmt: (f) => f2(f.t) },
  { key: 'p', name: 'P', hint: '斜率检验的双侧 P 值', fmt: (f) => fp(f.p) },
]

const N = X.length

export function Anscombe() {
  const [key, setKey] = useState('I')
  const selected = CLOUDS.findIndex((c) => c.key === key)

  // 帧 0 = 一个点都还没放；帧 k = 已经放进 k 个点。
  const p = usePlayer(N + 1, 2)
  const shown = p.i

  const fits = useMemo(
    () => CLOUDS.map((c) => (shown >= 1 ? fitOf(c.xs, c.ys, shown) : null)),
    [shown],
  )
  const full = useMemo(() => CLOUDS.map((c) => fitOf(c.xs, c.ys, N)), [])

  const xticks = [4, 8, 12, 16, 20]
  const yticks = [4, 8, 12]
  const atEnd = shown === N

  const note = (() => {
    if (shown === 0) return { em: '还没放点', text: '：按播放，11 个点会一个一个落进四张图，右边的汇总数字跟着重算。' }
    if (shown < 3) return { em: `放进 ${shown} 个点`, text: '：点太少，回归线还谈不上。四列数字各走各的。' }
    if (shown < N) return {
      em: `放进 ${shown} 个点`,
      text: fits[3]?.slope === null
        ? '：四列还对不齐。第四组的点到现在全落在 x = 8 上，x 一点没散开，斜率算不出来，那一列是空的。'
        : '：四列还是各走各的。继续放，看它们什么时候对齐。',
    }
    return { em: '11 个点放完', text: '：九行数字，四列全部对齐。左边四张图没有一张像另一张。' }
  })()

  return (
    <AlgoShell
      slug="anscombe"
      lede={
        <>
          1973 年 Frank Anscombe 造了四组各 11 个点。均值、方差、相关系数、回归线
          <span className="k">y = 3.00 + 0.50x</span>，连斜率检验的 t = 4.24、P = 0.0022，
          报到两位小数四组是同一行。点画出来，没有一张图像另一张。
        </>
      }
    >
      <h2>十一个点落下去，数字对齐了</h2>
      <p>
        回归和相关只看见三样东西：x 偏离自己均值的平方和、y 偏离自己均值的平方和，
        以及两者偏离量相乘之后的和。这三个数一定，斜率、截距、相关系数、
        连带斜率检验的 t 和 P 值就全定了。至于点是排成直线、弯成弧、被一个高点拽走，
        还是竖成一列再靠远处一个点撑住，这三个数都记不住。
      </p>
      <p>
        按播放看这件事发生：11 个点一个一个落进四张图，右边九行汇总数字每放一个点重算一次。
        前面几帧四列数字差得很远，放到第 11 个点，它们一齐对上。
        点一下任意一张图，那张图上会画出每个点到回归线的残差。
      </p>

      <div className="lab">
        <div className="lab-panels">
          {CLOUDS.map((c, ci) => {
            const fit = fits[ci]
            const on = ci === selected
            const line = fit && fit.slope !== null && fit.intercept !== null
              ? [toPx(3, fit.intercept + fit.slope * 3), toPx(20, fit.intercept + fit.slope * 20)]
              : null
            return (
              <div
                key={c.key}
                className={`lab-panel pick ${on ? 'on' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                onClick={() => setKey(c.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setKey(c.key)
                  }
                }}
              >
                <h4>{c.name}</h4>
                <svg viewBox={`0 0 ${PW} ${PH}`} role="img" aria-label={`${c.name} 散点`}>
                  {xticks.map((t) => {
                    const [px] = toPx(t, YMIN)
                    const [, yb] = toPx(t, YMIN)
                    return (
                      <g key={t}>
                        <line x1={px} y1={PT} x2={px} y2={yb} stroke={RULE} strokeWidth={1} />
                        <text x={px} y={PH - 10} textAnchor="middle" fontSize={10} fill={FAINT} fontFamily="ui-monospace, monospace">{t}</text>
                      </g>
                    )
                  })}
                  {yticks.map((t) => {
                    const [, py] = toPx(XMIN, t)
                    const [xl] = toPx(XMIN, t)
                    return (
                      <g key={t}>
                        <line x1={xl} y1={py} x2={PW - PR} y2={py} stroke={RULE} strokeWidth={1} />
                        <text x={6} y={py + 3} fontSize={10} fill={FAINT} fontFamily="ui-monospace, monospace">{t}</text>
                      </g>
                    )
                  })}

                  {/* 选中的那张画残差：每个点到回归线的竖直距离 */}
                  {on && line && fit && fit.slope !== null && fit.intercept !== null &&
                    c.xs.slice(0, shown).map((x, i) => {
                      const yhat = fit.intercept! + fit.slope! * x
                      const [x1p, y1p] = toPx(x, c.ys[i])
                      const [x2p, y2p] = toPx(x, yhat)
                      if (Math.hypot(x1p - x2p, y1p - y2p) < 1.5) return null
                      return <line key={i} x1={x1p} y1={y1p} x2={x2p} y2={y2p} stroke={RED} strokeWidth={1} strokeDasharray="3 2" opacity={0.7} />
                    })}

                  {line && (
                    <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} stroke={RED} strokeWidth={1.6} />
                  )}

                  {c.xs.slice(0, shown).map((x, i) => {
                    const [px, py] = toPx(x, c.ys[i])
                    const fresh = i === shown - 1 && !atEnd
                    return (
                      <circle key={i} cx={px} cy={py} r={fresh ? 6 : 4.2} fill={INK} stroke={fresh ? RED : '#faf7f0'} strokeWidth={fresh ? 2 : 1}>
                        <title>{`第 ${i + 1} 个点 (${x}, ${c.ys[i]})`}</title>
                      </circle>
                    )
                  })}
                </svg>
              </div>
            )
          })}
        </div>

        <div className="stat-grid">
          <span className="lbl">n = {shown}</span>
          {CLOUDS.map((c, i) => (
            <button key={c.key} className={i === selected ? 'on' : ''} onClick={() => setKey(c.key)}>{c.key}</button>
          ))}
          {ROWS.map((row) => (
            <span key={row.key} style={{ display: 'contents' }}>
              <span className="lbl" title={row.hint}>{row.name}</span>
              {fits.map((f, i) => (
                <span
                  key={CLOUDS[i].key}
                  className={`${i === selected ? 'on' : ''} ${atEnd ? 'settled' : ''}`}
                >
                  {f ? row.fmt(f) : '—'}
                </span>
              ))}
            </span>
          ))}
        </div>

        <div className="step-note">
          <em>{note.em}</em>{note.text}
        </div>

        <Player p={p} />

        <div className="legend">
          <span><i style={{ background: RED, height: 2, borderRadius: 0 }} />回归直线</span>
          <span><i style={{ background: 'transparent', borderTop: '1px dashed #d6452c', height: 0, borderRadius: 0 }} />点到直线的残差（点图可切换）</span>
          <span><i style={{ background: INK, borderRadius: 99 }} />数据点</span>
        </div>
        <div className="step-note">{CLOUDS[selected].blurb}</div>
      </div>

      <h2>连 P 值都一样</h2>
      <p>
        表里最后两行是对「斜率为 0」做的检验：t = {f2(full[0].t)}，双侧 P = {fp(full[0].p)}。
        四组一模一样。按 0.05 的门槛，四组都会得到同一个结论：斜率显著不为零，x 和 y 有关系。
      </p>
      <p>
        但这四组数据里，只有第一组适合用直线来概括。第二组的真实关系是一条抛物线，
        直线把它削平了；第三组的十个点自己排成另一条更陡的线，是一个离群点把回归线拽偏的；
        第四组的斜率完全来自一个点，删掉它，x 就没有任何变化，斜率不存在。
        同一个 P = 0.0022，背后是四件完全不同的事。
      </p>
      <p>
        所以 <Link to="/a/p-value">P 值</Link> 那一页说的「P 值只回答是不是巧合」，
        在这里能看到它的另一面：P 值连数据长什么形状都不知道，它没资格回答那个问题。
        先画图，再看 P。
      </p>

      <h2>这些数各自没看见什么</h2>
      <p>
        均值只记中心在哪。方差只记点离中心有多远，不记在哪个方向上远。
        相关系数和斜率只记 x、y 一起偏离均值的那一项乘积和，不记这些偏离是按什么次序发生的。
        II 的弯、III 的高点、IV 的那根竖线，都活在乘积和消掉之后剩下的残差里。
        残差不画出来就看不见，而汇总表从不画残差。
      </p>
      <p>
        表里各行的位数不一样：P 值报到 0.0022，y 的方差只报一位，其余都是两位。
        y 的方差多报一位会看到 4.13 / 4.13 / 4.12 / 4.12，再多一位是 4.127 / 4.128 / 4.123 / 4.123。
        这个零头是 Anscombe 手工凑数据留下的舍入，原始数据本来就只写到两位小数，第三位没有保证。
        它不改变上面那件事：任何一份按常规位数报出来的汇总表，都分不出这四组。
      </p>

      <Landing>
        回归输出的那一行，在散点图出现之前，上面四张里的任何一张都接得住。
        这是所有「先看汇总数字再下结论」的流程都会踩的坑，从论文里的回归表到看板上的同比数字。
        <Link to="/a/p-value"> P 值</Link> 量的是数据有多靠边，这一页是靠边之前先看的那张图。
      </Landing>
    </AlgoShell>
  )
}
