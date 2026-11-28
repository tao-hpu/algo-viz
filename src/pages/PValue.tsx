import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlgoShell, Landing } from '../components/AlgoShell'
import { Player } from '../components/Player'
import { usePlayer } from '../lib/player'

/* ────────────────────────────────────────────────────────────
   P 值 · 假设原假设成立，手头这份数据有多靠边
   核心直觉：P 值是 P(数据至少这么极端 | H₀)，不是 P(H₀ | 数据)。
   六个分数分成两组各三个，全部 20 种分法可以一个个数完，
   P 就是「至少这么开」的那几种占 20 的比例。分母能数，这个定义
   就不用背。
   第二块把随机性放回来：真效应固定，每做一次实验，观测差都在真
   效应附近抖一下，P 值跟着抖。样本量变大，钟形收窄，同一个效应
   被推到越来越靠边的位置。
   第三块把真效应设成 0，重复做实验：P 值在 0 到 1 上是平的。
   低于 0.05 的那一格，本来就会占大约二十分之一。
   ──────────────────────────────────────────────────────────── */

const VALUES = [1, 2, 3, 5, 7, 8] as const
const TOTAL = VALUES.reduce((s, v) => s + v, 0)

interface Split {
  a: number[]
  b: number[]
  diff: number
}

function buildSplits(): Split[] {
  const out: Split[] = []
  const rec = (start: number, acc: number[]) => {
    if (acc.length === 3) {
      const a = acc.map((i) => VALUES[i]).sort((p, q) => p - q)
      const used = new Set(a)
      const b = VALUES.filter((v) => !used.has(v))
      const sumA = a[0] + a[1] + a[2]
      out.push({ a, b, diff: (2 * sumA - TOTAL) / 3 })
      return
    }
    for (let i = start; i <= VALUES.length - (3 - acc.length); i++) {
      acc.push(i)
      rec(i + 1, acc)
      acc.pop()
    }
  }
  rec(0, [])
  out.sort((p, q) => p.diff - q.diff || p.a[0] - q.a[0] || p.a[1] - q.a[1])
  return out
}

const SPLITS = buildSplits()

type Side = 'one' | 'two'

/** 这一种分法算不算「至少和观测一样极端」。单侧只数观测那一边。 */
function isCounted(diff: number, obs: number, side: Side): boolean {
  if (side === 'two') return Math.abs(diff) >= Math.abs(obs) - 1e-9
  return obs >= 0 ? diff >= obs - 1e-9 : diff <= obs + 1e-9
}

function fmtP(p: number): string {
  if (p >= 0.9995) return '1'
  // 正态尾概率算到这里就被浮点吃光了，写成 0 正是本页说的那种假象。
  if (p < 0.0001) return '< 0.0001'
  if (p < 0.01) return p.toFixed(4)
  return p.toFixed(3)
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a))
  return sign * y
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2))
}

function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let x = Math.imul(t ^ (t >>> 15), 1 | t)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** Box-Muller：把两个均匀数变成一个标准正态数。 */
function gauss(rnd: () => number): number {
  const u = Math.max(rnd(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd())
}

const RED = '#d6452c'
const FAINT = '#9a968a'
const RULE = '#d9d2c4'
const INK = '#2a2a28'
const MOSS = '#4a6b52'

/* ── 第一块：把 20 种分法一个个数完 ───────────────────────── */

interface PermFrame {
  j: number            // 正在检查的分法下标，-1 = 起手 / 收尾
  k: number            // 到这一帧为止数进了几种
  counted: boolean
  em: string
  note: string
  done?: boolean
}

function buildPermFrames(obsIdx: number, side: Side): PermFrame[] {
  const obs = SPLITS[obsIdx]
  const frames: PermFrame[] = []
  const bar = side === 'two'
    ? `|差| ≥ ${Math.abs(obs.diff).toFixed(2)}`
    : obs.diff >= 0 ? `差 ≥ ${obs.diff.toFixed(2)}` : `差 ≤ ${obs.diff.toFixed(2)}`

  frames.push({
    j: -1, k: 0, counted: false,
    em: '先说清楚要数什么',
    note: `：观测到的差是 ${obs.diff.toFixed(2)}。把 20 种分法一种一种过，判据是 ${bar}。数出来几种，P 就是几比二十。`,
  })

  let k = 0
  SPLITS.forEach((s, j) => {
    const yes = isCounted(s.diff, obs.diff, side)
    if (yes) k++
    const shown = side === 'two' ? `|${s.diff.toFixed(2)}|` : s.diff.toFixed(2)
    frames.push({
      j, k, counted: yes,
      em: `第 ${j + 1} 种`,
      note: yes
        ? `：A = ${s.a.join('、')}，差 ${s.diff.toFixed(2)}。${shown} 够到判据 → 数进来，累计 ${k} 种。`
        : `：A = ${s.a.join('、')}，差 ${s.diff.toFixed(2)}。${shown} 没够到 → 跳过，累计还是 ${k} 种。`,
    })
  })

  frames.push({
    j: -1, k, counted: false, done: true,
    em: '二十种过完',
    note: `：有 ${k} 种至少和观测一样极端。P = ${k}/20 = ${fmtP(k / 20)}。这就是 P 值的全部定义，没有别的了。`,
  })
  return frames
}

const DW = 720
const DH = 196
const D_LEFT = 30
const D_RIGHT = 74
const AXIS_Y = 140
const D_MIN = -5.6
const D_MAX = 5.6

function dxOf(diff: number): number {
  return D_LEFT + ((diff - D_MIN) / (D_MAX - D_MIN)) * (DW - D_LEFT - D_RIGHT)
}

/** 同一个差值上有两种分法时，第二个点垫高一层，免得叠在一起。 */
function stackY(): number[] {
  const seen = new Map<number, number>()
  return SPLITS.map((s) => {
    const key = Math.round(s.diff * 3)
    const slot = seen.get(key) ?? 0
    seen.set(key, slot + 1)
    return AXIS_Y - 20 - slot * 17
  })
}

const DOT_Y = stackY()

/* ── 第二块 / 第三块：钟形与重复实验 ──────────────────────── */

const NW = 720
const NH = 248
const N_LEFT = 38
const N_RIGHT = 16
const N_TOP = 22
const N_BOTTOM = 40

const N_MIN = 8
const N_MAX = 400

function nFromT(t: number): number {
  return Math.round(N_MIN * Math.pow(N_MAX / N_MIN, t / 100))
}

function pdf(x: number, sigma: number): number {
  return Math.exp(-0.5 * (x / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI))
}

/** 横轴半宽：钟形要摆得下，真效应和这一次的观测差也都得留在画面里。 */
function spanOf(se: number, delta: number, obsDiff: number): number {
  return Math.max(0.12, 3.4 * se, Math.abs(delta) + 2.2 * se, Math.abs(obsDiff) * 1.15)
}

/** 标签朝向：先让两条线的标签背向而立，贴到画布边就改朝里，免得被裁掉。 */
function labelSide(px: number, prefer: 'left' | 'right', width: number): 'left' | 'right' {
  if (prefer === 'right' && px + width > NW - 4) return 'left'
  if (prefer === 'left' && px - width < 4) return 'right'
  return prefer
}

/** 按半宽挑一个整齐的刻度间隔，横轴上留三四个标号。 */
function tickStep(span: number): number {
  for (const s of [0.1, 0.2, 0.25, 0.5, 1, 2, 5]) if (span / s <= 3.2) return s
  return 10
}

const BINS = 20
const BATCHES = 40
const PER_BATCH = 25
const SIMS = BATCHES * PER_BATCH

/** 每帧一份累积直方图快照：从空到 1000 次，播放时能看着它长平。 */
function buildHistFrames(seed: number, se: number, delta: number): number[][] {
  const rnd = mulberry32(seed * 7919 + 13)
  const counts = new Array<number>(BINS).fill(0)
  const frames: number[][] = [counts.slice()]
  for (let b = 0; b < BATCHES; b++) {
    for (let i = 0; i < PER_BATCH; i++) {
      const d = delta + gauss(rnd) * se               // 和上一块同一个实验，只是重复做
      const p = 2 * (1 - normalCdf(Math.abs(d) / se))
      counts[Math.min(BINS - 1, Math.floor(p * BINS))]++
    }
    frames.push(counts.slice())
  }
  return frames
}

export function PValue() {
  /* 第一块 */
  const obsInitial = SPLITS.findIndex((s) => s.a[0] === 5 && s.a[1] === 7 && s.a[2] === 8)
  const [obsIdx, setObsIdx] = useState(obsInitial < 0 ? SPLITS.length - 1 : obsInitial)
  const [side, setSide] = useState<Side>('two')

  const permFrames = useMemo(() => buildPermFrames(obsIdx, side), [obsIdx, side])
  const perm = usePlayer(permFrames.length, 6)
  // 换观测结果或换单双侧 = 换了一道题，帧数组长度不变，播放器不会自己退回开头。
  const { reset: permReset } = perm
  useEffect(() => { permReset() }, [obsIdx, side, permReset])

  const pf = permFrames[perm.i]
  const obs = SPLITS[obsIdx]
  const checked = pf.done ? SPLITS.length : Math.max(0, pf.j + 1)
  const cur = pf.j >= 0 ? SPLITS[pf.j] : null
  const mean3 = (xs: number[]) => (xs[0] + xs[1] + xs[2]) / 3

  /* 第二块 */
  const [nT, setNT] = useState(28)
  const [deltaStep, setDeltaStep] = useState(8)
  const [trial, setTrial] = useState(1)

  const n = nFromT(nT)
  const delta = deltaStep * 0.05
  const se = Math.sqrt(2 / n)

  // 一次实验 = 从以真效应为中心、宽度为标准误的钟形里抽一个观测差。
  // 每一次实验用自己的种子，所以第 t 次的结果是固定的，往回数就是真的历史。
  const draws = useMemo(() => {
    const out: number[] = []
    for (let t = Math.max(1, trial - 5); t <= trial; t++) {
      out.push(delta + gauss(mulberry32(t * 104729 + 17)) * se)
    }
    return out
  }, [trial, delta, se])
  const obsDiff = draws[draws.length - 1]
  const zObs = Math.abs(obsDiff) / se
  const pObs = 2 * (1 - normalCdf(zObs))

  // 横轴随 n、δ 和这一次的观测差伸缩：钟形收窄时放大，观测差跑远时跟着退。
  const span = spanOf(se, delta, obsDiff)
  const X_MIN = -span
  const X_MAX = span
  const step = tickStep(span)
  const xTicks: number[] = []
  for (let t = -Math.floor(span / step) * step; t <= span + 1e-9; t += step) {
    xTicks.push(Math.abs(t) < 1e-9 ? 0 : t)
  }

  const yPeak = pdf(0, se)
  const toN = (x: number, y: number): [number, number] => [
    N_LEFT + ((x - X_MIN) / (X_MAX - X_MIN)) * (NW - N_LEFT - N_RIGHT),
    NH - N_BOTTOM - (y / (yPeak * 1.2)) * (NH - N_TOP - N_BOTTOM),
  ]

  // 两条竖线的标签：背向而立，贴边的那个再翻回来
  const deltaPx = toN(delta, 0)[0]
  const obsPx = toN(obsDiff, 0)[0]
  const deltaRight = delta >= obsDiff
  const deltaSide = labelSide(deltaPx, deltaRight ? 'right' : 'left', 132)
  const obsSide = labelSide(obsPx, deltaRight ? 'left' : 'right', 116)

  let curve = ''
  for (let i = 0; i <= 140; i++) {
    const x = X_MIN + ((X_MAX - X_MIN) * i) / 140
    const [px, py] = toN(x, pdf(x, se))
    curve += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ' ' + py.toFixed(1)
  }

  const tail = (from: number, to: number) => {
    const lo = Math.max(X_MIN, Math.min(from, to))
    const hi = Math.min(X_MAX, Math.max(from, to))
    if (hi - lo < 1e-4) return ''
    let d = ''
    for (let i = 0; i <= 44; i++) {
      const x = lo + ((hi - lo) * i) / 44
      const [px, py] = toN(x, pdf(x, se))
      d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ' ' + py.toFixed(1)
    }
    const [hx, hy] = toN(hi, 0)
    const [lx, ly] = toN(lo, 0)
    return `${d} L${hx.toFixed(1)} ${hy.toFixed(1)} L${lx.toFixed(1)} ${ly.toFixed(1)} Z`
  }

  /* 第三块 */
  const [histSeed, setHistSeed] = useState(1)
  const histFrames = useMemo(() => buildHistFrames(histSeed, se, delta), [histSeed, se, delta])
  const hist = usePlayer(histFrames.length, 8)
  // 帧数组换了但长度不变，播放器不会自己退回开头，和第一块同一个坑。
  const { reset: histReset } = hist
  useEffect(() => { histReset() }, [histSeed, se, delta, histReset])
  const counts = histFrames[hist.i]
  const done = counts.reduce((s, c) => s + c, 0)
  const below = counts[0]
  // 纵轴钉在「每格期望」的 1.9 倍：期望线从头到尾停在同一高度，
  // 柱子只在它上下抖，不会因为换一批就整张图重新缩放。
  const expect = done / BINS
  const yTop = Math.max(6, expect * 1.9)

  const HW = 720
  const HH = 232
  const H_LEFT = 30
  const H_RIGHT = 12
  const H_BASE = 186
  const H_TOP = 20
  const slot = (HW - H_LEFT - H_RIGHT) / BINS
  const hy = (c: number) => H_BASE - (c / yTop) * (H_BASE - H_TOP)

  return (
    <AlgoShell
      slug="p-value"
      lede={
        <>
          P 值的 P 是 <span className="k">probability</span>。它回答的是：假如两组其实没差别，
          手头这份数据、以及比它更极端的数据，会占全部可能性的多大比例。
          它不是「原假设为真的概率」。
        </>
      }
    >
      <h2>先把分母数完</h2>
      <p>
        六个人做了同一件事，分数是 1、2、3、5、7、8。其中三个人用了新方法，得分 5、7、8，
        另外三个用旧方法，得分 1、2、3。新方法这组平均高出 4.67 分。这个差能说明新方法更好吗？
      </p>
      <p>
        原假设的说法是：方法没起作用，分数本来就是那六个，谁被分到哪一组纯属偶然。
        如果真是这样，六个分数分成两组各三个，<span className="k">C(6,3) = 20</span> 种分法一样可能，
        我们只是碰巧撞上了其中一种。那就把这 20 种全列出来，看看「新方法组高出 4.67 分」
        这件事，在里面算不算稀奇。
      </p>
      <p>
        下面每个点是一种分法，横坐标是那种分法下两组的均值差。按播放，20 种会被一种一种检查过去：
        够得上判据的染红并计入，够不上的留灰。数完了，红点的个数除以 20 就是 P 值。
      </p>

      <div className="lab">
        <div className="pair">
          <div className="grp obs">
            <span>观测</span>
            {obs.a.map((v, i) => <b key={i}>{v}</b>)}
            <span className="vs">对</span>
            {obs.b.map((v, i) => <b key={i} className="dim">{v}</b>)}
            <span className="mean">差 {obs.diff.toFixed(2)}</span>
          </div>
          {cur ? (
            <div className="grp now">
              <span>第 {pf.j + 1} 种</span>
              {cur.a.map((v, i) => <b key={i}>{v}</b>)}
              <span className="vs">对</span>
              {cur.b.map((v, i) => <b key={i} className="dim">{v}</b>)}
              <span className="mean">
                {mean3(cur.a).toFixed(2)} − {mean3(cur.b).toFixed(2)} = {cur.diff.toFixed(2)}
              </span>
            </div>
          ) : (
            <div className="grp now empty">
              <span>{pf.done ? '二十种都过完了' : '按播放开始一种一种数'}</span>
            </div>
          )}
        </div>

        <svg viewBox={`0 0 ${DW} ${DH}`} role="img" aria-label="20 种分法的均值差，逐个检查">
          {side === 'two' ? (
            <>
              <rect x={dxOf(D_MIN)} y={24} width={Math.max(0, dxOf(-Math.abs(obs.diff)) - dxOf(D_MIN))} height={AXIS_Y - 24} fill="rgba(214,69,44,0.08)" />
              <rect x={dxOf(Math.abs(obs.diff))} y={24} width={Math.max(0, dxOf(D_MAX) - dxOf(Math.abs(obs.diff)))} height={AXIS_Y - 24} fill="rgba(214,69,44,0.08)" />
            </>
          ) : obs.diff >= 0 ? (
            <rect x={dxOf(obs.diff)} y={24} width={dxOf(D_MAX) - dxOf(obs.diff)} height={AXIS_Y - 24} fill="rgba(214,69,44,0.08)" />
          ) : (
            <rect x={dxOf(D_MIN)} y={24} width={dxOf(obs.diff) - dxOf(D_MIN)} height={AXIS_Y - 24} fill="rgba(214,69,44,0.08)" />
          )}

          <line x1={dxOf(D_MIN)} y1={AXIS_Y} x2={dxOf(D_MAX)} y2={AXIS_Y} stroke={RULE} />
          {[-4, -2, 0, 2, 4].map((t) => (
            <g key={t}>
              <line x1={dxOf(t)} y1={AXIS_Y} x2={dxOf(t)} y2={AXIS_Y + 5} stroke={FAINT} />
              <text x={dxOf(t)} y={AXIS_Y + 19} textAnchor="middle" fontSize={11} fill={FAINT} fontFamily="ui-monospace, monospace">{t}</text>
            </g>
          ))}
          <text x={dxOf(D_MAX) + 6} y={AXIS_Y + 19} fontSize={11} fill={FAINT} fontFamily="ui-monospace, monospace">均值差</text>

          {/* 判据的边界：观测值本身。虚线标出来，红区就是「至少这么极端」。 */}
          {(side === 'two' ? [Math.abs(obs.diff), -Math.abs(obs.diff)] : [obs.diff]).map((m, i) => (
            <line key={i} x1={dxOf(m)} y1={24} x2={dxOf(m)} y2={AXIS_Y} stroke={RED} strokeWidth={1.2} strokeDasharray="4 3" opacity={0.75} />
          ))}

          {SPLITS.map((s, i) => {
            const seen = i < checked
            const now = i === pf.j
            const yes = isCounted(s.diff, obs.diff, side)
            const fill = !seen ? '#e4ded1' : yes ? RED : '#c2bbab'
            return (
              <circle
                key={i}
                cx={dxOf(s.diff)}
                cy={DOT_Y[i]}
                r={now ? 8 : seen ? 6 : 4.5}
                fill={fill}
                stroke={now ? INK : seen && yes ? '#faf7f0' : 'none'}
                strokeWidth={now ? 2 : 1.5}
              >
                <title>{`A ${s.a.join(' ')} / B ${s.b.join(' ')} · 差 ${s.diff.toFixed(2)}`}</title>
              </circle>
            )
          })}

          <text x={DW - D_RIGHT + 10} y={46} fontSize={12} fill={FAINT} fontFamily="ui-monospace, monospace">数进</text>
          <text x={DW - D_RIGHT + 10} y={70} fontSize={22} fill={RED} fontFamily="ui-monospace, monospace">{pf.k}</text>
          <text x={DW - D_RIGHT + 10} y={90} fontSize={12} fill={FAINT} fontFamily="ui-monospace, monospace">/ 20</text>
        </svg>

        <div className="step-note">
          <em>{pf.em}</em>{pf.note}
        </div>

        <Player
          p={perm}
          extra={
            <div className="seg" role="group" aria-label="单侧或双侧">
              <button className={side === 'one' ? 'on' : ''} onClick={() => setSide('one')}>单侧</button>
              <button className={side === 'two' ? 'on' : ''} onClick={() => setSide('two')}>双侧</button>
            </div>
          }
        />

        <div className="controls">
          <div className="control" style={{ flex: '1 1 260px' }}>
            <label>
              把哪一种当观测结果
              <b>差 {obs.diff.toFixed(2)}</b>
            </label>
            <input
              type="range"
              min={0}
              max={SPLITS.length - 1}
              value={obsIdx}
              aria-label="选择一种分法作为观测结果"
              onChange={(e) => setObsIdx(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="readout">
          <div className="item">
            <span className="lbl">观测到的差</span>
            <span className="val">{obs.diff.toFixed(2)}</span>
          </div>
          <div className="item">
            <span className="lbl">已检查</span>
            <span className="val">{checked}/20</span>
          </div>
          <div className="item">
            <span className="lbl">至少这么极端</span>
            <span className="val">{pf.k}</span>
          </div>
          <div className="item">
            <span className="lbl">{pf.done ? 'P 值' : '数到这里'}</span>
            <span className="val">{pf.done ? fmtP(pf.k / 20) : `${pf.k}/20`}</span>
          </div>
        </div>

        <div className="legend">
          <span><i style={{ background: RED, borderRadius: 99 }} />数进 P 值</span>
          <span><i style={{ background: '#c2bbab', borderRadius: 99 }} />查过，不够极端</span>
          <span><i style={{ background: '#e4ded1', borderRadius: 99 }} />还没查到</span>
          <span><i style={{ background: 'transparent', borderLeft: '2px dashed #d6452c', width: 0, height: 12, borderRadius: 0 }} />判据的边界</span>
        </div>
      </div>

      <p>
        默认是双侧：只问「差有这么大吗」，不管是新方法高还是旧方法高。观测的那一种落在最右端，
        和它镜像的 A = 1、2、3 落在最左端，两种都够到判据，所以 P = 2/20 = 0.10。
        切成单侧就只数「新方法高出这么多」的那一边，P = 1/20 = 0.05。
        单侧该在看数据之前就定好方向，不能看完结果再挑一边，那等于把判据放宽了一倍。
      </p>
      <p>
        拖动下面那条滑块换一种分法当观测结果，红点会挪，判据的虚线跟着挪，P 值跟着变。
        挪到中间，双侧的 P 会一路涨到 1：观测差是 0 的时候，20 种分法个个都「至少这么极端」。
        P = 1 的意思只是数据落在原假设最典型的位置，不是原假设被证明了。
        单侧因为只数半边，最大只到 0.55。
      </p>

      <h2>同样的效应，P 值每次都不一样</h2>
      <p>
        上面那一块把随机性藏起来了：20 种分法摆在那里，数一遍就有答案。真实的实验没有这么干净，
        你只做一次，拿到一个差值，而这个差值每次都不同。这一块把随机性放回来。
      </p>
      <p>
        设定：两组各 n 个人，组内标准差是 1，两组的<span className="k">真</span>差固定为 δ。
        黑色钟形是原假设（真差为 0）下，观测差会怎么散，宽度是标准误 <span className="k">√(2/n)</span>。
        墨绿竖线是真效应 δ 所在的位置，它不随机。红线是你这一次实验<span className="k">量到</span>的差，
        它围着 δ 抖。P 值按红线算，不按墨绿线算。
      </p>
      <p>
        反复按「再做一次实验」，δ 和 n 都没动，红线却每次落在不同地方，P 值跟着跳。
        这就是为什么单看一次实验的 P 值会失手。然后把 n 往右拖：钟形收窄，红线的抖动幅度也跟着变小，
        同一个 δ 被推到越来越靠边的位置，P 值整体往下掉。效应一个字都没变。
      </p>

      <div className="lab">
        <svg viewBox={`0 0 ${NW} ${NH}`} role="img" aria-label="真效应固定时，一次实验的观测差与 P 值">
          <path d={tail(Math.abs(obsDiff), X_MAX)} fill="rgba(214,69,44,0.16)" />
          <path d={tail(X_MIN, -Math.abs(obsDiff))} fill="rgba(214,69,44,0.16)" />
          <line x1={toN(X_MIN, 0)[0]} y1={toN(0, 0)[1]} x2={toN(X_MAX, 0)[0]} y2={toN(0, 0)[1]} stroke={RULE} />
          {xTicks.map((t) => (
            <text key={t} x={toN(t, 0)[0]} y={NH - 16} textAnchor="middle" fontSize={11} fill={FAINT} fontFamily="ui-monospace, monospace">
              {step < 1 ? t.toFixed(step === 0.25 ? 2 : 1) : String(t)}
            </text>
          ))}
          <text x={toN(X_MAX, 0)[0]} y={NH - 16} textAnchor="end" fontSize={11} fill={FAINT} fontFamily="ui-monospace, monospace">观测差</text>
          <path d={curve} fill="none" stroke={INK} strokeWidth={1.7} />

          {/* 之前几次实验留下的淡痕，用来看抖动的幅度 */}
          {draws.slice(0, -1).map((d, i) => (
            <line key={i} x1={toN(d, 0)[0]} y1={toN(0, 0)[1]} x2={toN(d, 0)[0]} y2={toN(0, yPeak * 0.5)[1]} stroke={RED} strokeWidth={1} opacity={0.16} />
          ))}

          <line x1={deltaPx} y1={toN(0, 0)[1]} x2={deltaPx} y2={N_TOP + 4} stroke={MOSS} strokeWidth={1.4} strokeDasharray="5 4" />
          <text
            x={deltaPx + (deltaSide === 'right' ? 6 : -6)}
            y={N_TOP + 14}
            textAnchor={deltaSide === 'right' ? 'start' : 'end'}
            fontSize={11} fill={MOSS} fontFamily="ui-monospace, monospace"
          >真效应 δ = {delta.toFixed(2)}</text>

          <line x1={obsPx} y1={toN(0, 0)[1]} x2={obsPx} y2={N_TOP + 4} stroke={RED} strokeWidth={1.8} />
          <circle cx={obsPx} cy={toN(0, 0)[1]} r={4.5} fill={RED} />
          <text
            x={obsPx + (obsSide === 'right' ? 6 : -6)}
            y={N_TOP + 30}
            textAnchor={obsSide === 'right' ? 'start' : 'end'}
            fontSize={11} fill={RED} fontFamily="ui-monospace, monospace"
          >这次量到 {obsDiff.toFixed(2)}</text>
        </svg>

        <div className="controls">
          <button className="btn primary" onClick={() => setTrial((t) => t + 1)}>再做一次实验</button>
          <div className="control" style={{ flex: '1 1 200px' }}>
            <label>每组人数 n <b>{n}</b></label>
            <input type="range" min={0} max={100} value={nT} aria-label="每组人数" onChange={(e) => setNT(Number(e.target.value))} />
          </div>
          <div className="control" style={{ flex: '1 1 200px' }}>
            <label>真效应 δ <b>{delta.toFixed(2)}</b></label>
            <input type="range" min={0} max={24} value={deltaStep} aria-label="真效应大小" onChange={(e) => setDeltaStep(Number(e.target.value))} />
          </div>
        </div>

        <div className="readout">
          <div className="item">
            <span className="lbl">真效应 δ</span>
            <span className="val" style={{ color: MOSS }}>{delta.toFixed(2)}</span>
          </div>
          <div className="item">
            <span className="lbl">这次量到</span>
            <span className="val">{obsDiff.toFixed(2)}</span>
          </div>
          <div className="item">
            <span className="lbl">标准误</span>
            <span className="val">{se.toFixed(3)}</span>
          </div>
          <div className="item">
            <span className="lbl">z</span>
            <span className="val">{zObs.toFixed(2)}</span>
          </div>
          <div className="item">
            <span className="lbl">双侧 P</span>
            <span className="val">{fmtP(pObs)}</span>
          </div>
        </div>

        <div className="step-note">
          {delta === 0
            ? <>真效应被拖到 <em>0</em>：原假设是真的。红线照样会跑出去，P 值照样可能很小。下面一块就在数这件事发生得有多频繁。</>
            : pObs < 0.05
              ? <>这一次的 P 是 <em>{fmtP(pObs)}</em>，低于 0.05。换一次实验它可能就回到 0.05 上面，δ 和 n 都没变。</>
              : <>这一次的 P 是 <em>{fmtP(pObs)}</em>，在 0.05 以上。多按几次「再做一次实验」，看它能跳到多低。</>}
        </div>

        <div className="legend">
          <span><i style={{ background: INK, height: 2, borderRadius: 0 }} />原假设下观测差的分布</span>
          <span><i style={{ background: 'transparent', borderLeft: '2px dashed #4a6b52', width: 0, height: 12, borderRadius: 0 }} />真效应 δ</span>
          <span><i style={{ background: RED }} />这一次量到的差</span>
          <span><i style={{ background: 'rgba(214,69,44,0.3)' }} />两条尾巴的面积 = P</span>
        </div>
      </div>

      <h2>原假设为真时，P 值是平的</h2>
      <p>
        这一块把上面那个实验重复 {SIMS} 次，δ 和 n 都取上面滑块当前的值，每次记下 P 值落进哪一格。
        按播放，柱子一批一批长出来。
      </p>
      <p>
        先把上面的 δ 拖到 0，两组确实没差别，再看这张图：柱子在墨绿虚线上下抖，没有哪一格一路往上冲。
        这说明原假设为真时，P 值在 0 到 1 之间是均匀的，拿到 0.02 和拿到 0.87 一样容易。
        最左边那一格是 P &lt; 0.05，它占掉大约二十分之一，不是因为有什么效应，而是因为格子就那么宽。
        这时候 n 拖到哪儿都一样平，样本量再大也降不下这个误判率。
      </p>
      <p>
        然后把 δ 拖回去：整张图朝左边倒，P 值堆到小的那一端，n 越大堆得越狠。
        平的还是倒的，就是「没效应」和「有效应」在 P 值上的全部差别。
      </p>

      <div className="lab">
        <svg viewBox={`0 0 ${HW} ${HH}`} role="img" aria-label="原假设为真时 P 值的累积直方图">
          {counts.map((c, i) => {
            const x = H_LEFT + i * slot
            const y = hy(c)
            return (
              <rect key={i} x={x + 1.5} y={Math.min(y, H_BASE)} width={slot - 3} height={Math.max(0, H_BASE - y)} fill={i === 0 ? 'rgba(214,69,44,0.75)' : '#c9c2b2'}>
                <title>{`P 落在 ${(i / BINS).toFixed(2)}–${((i + 1) / BINS).toFixed(2)}：${c} 次`}</title>
              </rect>
            )
          })}
          {done > 0 && (
            <>
              <line x1={H_LEFT} y1={hy(expect)} x2={HW - H_RIGHT} y2={hy(expect)} stroke={MOSS} strokeDasharray="5 4" />
              <text x={HW - H_RIGHT} y={hy(expect) - 7} textAnchor="end" fontSize={11} fill={MOSS} fontFamily="ui-monospace, monospace">
                {delta === 0 ? `每格期望 ${expect.toFixed(1)}` : `均匀的话每格 ${expect.toFixed(1)}`}
              </text>
            </>
          )}
          <line x1={H_LEFT} y1={H_BASE} x2={HW - H_RIGHT} y2={H_BASE} stroke={RULE} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <text key={t} x={H_LEFT + t * (HW - H_LEFT - H_RIGHT)} y={H_BASE + 20} textAnchor="middle" fontSize={11} fill={FAINT} fontFamily="ui-monospace, monospace">{t}</text>
          ))}
          <text x={H_LEFT} y={H_BASE + 38} fontSize={11} fill={FAINT} fontFamily="ui-monospace, monospace">P 值落在哪一格</text>
        </svg>

        <div className="step-note">
          {done === 0
            ? <>还没开始。按播放，每一批 <em>{PER_BATCH}</em> 次实验，共 {BATCHES} 批，用的是 δ = {delta.toFixed(2)}、n = {n}。</>
            : delta === 0
              ? <>δ = 0，已经做了 <em>{done}</em> 次实验。每格期望 {expect.toFixed(1)} 次，P &lt; 0.05 的有 <em>{below}</em> 次，占 {(below / done * 100).toFixed(1)}%，理论上就是 5%。</>
              : <>δ = <em>{delta.toFixed(2)}</em>，已经做了 {done} 次实验。图朝左倒了，P &lt; 0.05 的有 <em>{below}</em> 次，占 {(below / done * 100).toFixed(1)}%。这个比例就是这套设定下的检验效能。</>}
        </div>

        <Player
          p={hist}
          extra={<button className="btn" onClick={() => setHistSeed((s) => s + 1)}>换一批随机数</button>}
        />

        <div className="readout">
          <div className="item">
            <span className="lbl">已做实验</span>
            <span className="val">{done}</span>
          </div>
          <div className="item">
            <span className="lbl">P &lt; 0.05</span>
            <span className="val">{below}</span>
          </div>
          <div className="item">
            <span className="lbl">占比</span>
            <span className="val">{done ? (below / done * 100).toFixed(1) + '%' : '—'}</span>
          </div>
          <div className="item">
            <span className="lbl">δ = 0 时应为</span>
            <span className="val" style={{ color: MOSS }}>5.0%</span>
          </div>
        </div>
      </div>

      <p>
        这张图解释了 0.05 到底是什么：它是你愿意接受的误判率。原假设为真时，每 20 次实验就会有大约 1 次
        撞出低于 0.05 的 P 值。把门槛定在 0.05，等于说「二十分之一的误判我认了」。
        门槛不是越低越好，也不是哪个数更科学，是误判的代价有多大。
      </p>

      <h2>0.05 是一条约定线</h2>
      <p>
        0.05 来自习惯，不是定理。粒子物理宣布新发现要到大约 5σ（P 约 3×10⁻⁷），
        全基因组关联研究要到 5×10⁻⁸，因为它们同时在检验上百万个位点，
        按 0.05 来会被上面那张图里的误判淹没。
      </p>
      <p>
        连续分布的检验报出 P = 0，多半是被显示成了 .000，规范写法是 P &lt; 0.001。
        真正会露出问题的是刚好低于 0.05 的那一窄条：反复换分析方法、剔点、加样本，直到跨过线，
        结果就会堆在那里。上面那张直方图是「没效应」时该有的样子，平的。
        一堆研究的 P 值在 0.05 下方鼓出一个包，那就不是随机能解释的了。
      </p>

      <Landing>
        对照试验和 A/B 测试报出来的 P，都是这个比例：在「其实没差别」的世界里，手头结果有多靠边。
        它不管差别有多大，也不管这个差别是不是因果（那取决于分组是不是随机的）。
        差别有多大、图长什么样，要另外看：四组汇总数字几乎一模一样、画出来完全不像的例子在
        <Link to="/a/anscombe"> Anscombe 四重奏</Link>。
      </Landing>
    </AlgoShell>
  )
}
