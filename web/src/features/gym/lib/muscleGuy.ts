// The figure on Today: a front-facing muscle man who fills up from the
// feet as lifts are checked off, then holds a bodybuilding pose once the
// list is done. Plain SVG, no dependencies; colors come from gym.css
// (.mg-*) and the user's accent.
//
// Every path is a list of points bent by a small skeleton (curved spine,
// planted feet, soft joints). Each joint is a damped spring that starts a
// beat after the one before it, so weight moves up through the body.

type Pt = [number, number]
type Kind = 'leg' | 'torso' | 'arm' | 'head'
type Pose = Record<string, number>
interface Key { t: number; p: Pose; w: number; up?: boolean; hold?: number }

// ---- Drawing: right half only, mirrored for the left -----------------
// m = muscle (fills), n = other body (fills), b = outline, c = cut line.
const m = (k: string, d: string) => `<path class="mg-m" data-m="${k}" d="${d}"/>`
const b = (d: string) => `<path class="mg-b" d="${d}"/>`
const c = (d: string) => `<path class="mg-c" d="${d}"/>`

const S: Pt = [50, 80], E: Pt = [69, 146], W: Pt = [82, 204] // shoulder, elbow, wrist
const H: Pt = [20, 204], K: Pt = [25, 293], A: Pt = [28, 366] // hip, knee, ankle

const torso=b('M0 48L12 46L15 56L36 65L54 72L54 96L51 112L41 140L28 168L26 184L34 200L0 216Z')
 +m('traps','M4 55L12 46L17 57L43 67L28 71L5 69Z')
 +m('lats','M48 97L53 101L49 122L35 152L31 147L38 124L43 106Z')
 +m('chest','M2 75L22 71L40 75L48 88L45 100L33 108L11 109L2 104Z')+c('M7 84L40 81M6 91L44 89M7 98L42 97M12 104L34 103')
 +m('obliques','M32 112L40 108L37 118L30 121Z')+m('obliques','M30 124L36 121L34 130L29 133Z')+m('obliques','M28 136L33 133L31 143L27 145Z')
 +m('obliques','M24 147L30 148L26 168L25 184L21 191L20 168Z')+c('M22 158L28 155M21 168L26 165M21 178L25 175')
 +[[112,11],[126,12],[141,13]].map(([y,h])=>m('core',`M2 ${y+1}L16 ${y-1}L19 ${y+3}L18 ${y+h}L2 ${y+h}Z`)).join('')
 +m('core','M2 157L17 157L18 168L13 187L6 201L2 206Z')+c('M14 160L10 180L5 196')
 +m('hip flexors','M22 194L32 187L34 199L18 209L10 208Z');
const upper=b('M37 68L53 65L67 75L72 92L78 112L79 132L76 150L62 150L55 134L45 112L41 94Z')
 +m('triceps','M71 98L77 114L78 132L75 145L71 141L71 122L66 107Z')+m('triceps','M45 104L52 122L61 143L57 140L49 126Z')
 +m('biceps','M50 105L60 109L67 119L70 137L67 146L60 137L53 121Z')+c('M57 111L64 124L66 140')
 +m('side delts','M43 69L54 67L66 77L70 93L64 106L59 94L53 80Z')+m('front delts','M40 72L50 80L57 95L61 107L50 102L44 90Z')+c('M57 71L63 90M61 75L66 94M46 80L55 100');
const fore=b('M61 143L77 142L87 154L91 172L88 202L93 209L92 221L85 229L74 226L72 212L74 203L65 180L60 160Z')
 +m('forearms','M74 145L85 156L88 172L85 202L81 203L79 180L71 158Z')+m('forearms','M64 148L71 162L78 183L80 203L76 203L67 180L62 162Z')+c('M78 153L84 172L83 192M67 162L74 184')
 +`<path class="mg-n" d="M75 207L87 205L91 211L89 220L83 226L76 223L74 213Z"/>`+c('M76 215L89 212M80 215L81 224M84 214L86 222');
const thigh=b('M2 210L10 202L34 192L46 214L50 238L45 262L37 284L35 298L15 298L12 280L5 244Z')
 +m('quads','M35 196L44 214L48 238L43 262L36 282L33 268L36 240L34 214Z')
 +m('quads','M20 208L31 200L33 216L34 238L30 264L26 279L21 256L17 226Z')
 +m('quads','M13 246L18 257L25 282L22 289L14 284L11 264Z')
 +m('adductors','M4 213L14 207L15 226L16 244L10 247L5 230Z')+c('M39 210L44 238L39 262M25 208L28 238L26 266M8 216L12 238M15 258L20 278');
const shin=b('M14 292L35 290L43 312L42 332L34 366L40 382L40 391L17 391L15 382L20 366L10 330L10 310Z')
 +`<path class="mg-n" d="M19 287L31 286L34 292L30 299L20 299L17 293Z"/>`
 +m('calves','M35 300L42 314L40 334L32 364L30 350L33 322Z')+m('calves','M15 302L20 322L24 350L23 365L12 331L11 312Z')
 +`<path class="mg-n" d="M22 303L31 302L30 325L28 365L25 365L23 325Z"/><path class="mg-n" d="M21 370L32 369L38 382L38 388L18 388L17 382Z"/>`+c('M37 308L37 334M15 312L18 336M24 380L24 387M29 380L29 387');
const head = `<path class="mg-b" d="M-11 34L-14 57L0 66L14 57L11 34Z"/><path class="mg-n" d="M-9 46L-3 63L-11 57ZM9 46L3 63L11 57Z"/><path class="mg-b" d="M0 -1L11 1L17 9L17 23L16 33L9 43L4 46L-4 46L-9 43L-16 33L-17 23L-17 9L-11 1Z"/><path class="mg-n" d="M-14 13L-10 10L12 11L14 15L14 24L13 32L7 40L3 43L-3 43L-7 40L-13 32L-14 24Z"/><path class="mg-h" d="M-17 16L-17 5L-11 -5L3 -8L14 -4L18 5L17 16L14 9L5 8L-4 5L-11 8L-14 11Z"/><path class="mg-c" d="M-11 18L-3 20M11 18L3 20M0 21L2 29L-1 29M-4 35L4 35M-13 26L-8 34M13 26L8 34"/>`;

/** Pose values. Hips: px py shift, pt tilt. Chest: ct tilt, tw turn, wide,
 *  cr crunch. Head: hn turn, hl tilt, dip. pump = squeeze.
 *  Per side (…R / …L): sh shoulder height, u upper arm, f forearm, w wrist
 *  (degrees, up and out positive), x y foot placement, kn knee out. */
const N: Pose = { px: 0, py: 0, pt: 0, ct: 0, tw: 0, wide: 1, cr: 0, hn: 0, hl: 0, dip: 0, pump: 0 }
for (const k of ['sh', 'u', 'f', 'w', 'x', 'y', 'kn']) { N[k + 'R'] = 0; N[k + 'L'] = 0 }
const KEYS = Object.keys(N)

/** Per-side values are written [right, left]. */
function P(o: Record<string, number | Pt>): Pose {
  const r = { ...N }
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'number') r[k] = v
    else { r[k + 'R'] = v[0]; r[k + 'L'] = v[1] }
  }
  return r
}

const POSES: Record<string, Pose> = {
  'Front double biceps': P({ px:-5,py:3,pt:3,ct:-3,tw:9,wide:1.05,sh:[5,2],u:[95,86],f:[210,199],w:[28,22],x:[17,5],y:[4,-1],kn:[5,1],hn:20,hl:4,pump:1}),
  'Single-arm biceps': P({ px:-8,py:4,pt:5,ct:-6,tw:-10,wide:1.03,sh:[8,-3],u:[99,43],f:[216,-73],w:[32,-12],x:[20,4],y:[4,-1],kn:[6,1],hn:30,hl:7,pump:1}),
  'Front lat spread': P({ px:-3,py:2,pt:2,ct:-1,tw:5,wide:1.14,sh:[4,3],u:[50,46],f:[-61,-65],w:[-18,-18],x:[14,5],y:[3,-1],kn:[4,1],hn:-10,dip:-2,pump:1}),
  'Most muscular': P({ px:-4,py:10,pt:-2,ct:5,tw:-12,wide:1.07,cr:.05,sh:[9,11],u:[36,28],f:[-86,-96],w:[-20,-14],x:[22,9],y:[6,-2],kn:[12,8],hn:12,hl:-3,dip:9,pump:1}),
  'Hands-on-hips most muscular': P({ px:4,py:6,pt:-3,ct:3,tw:11,wide:1.06,cr:.03,sh:[11,9],u:[33,39],f:[-60,-55],w:[-16,-16],x:[7,19],y:[-1,5],kn:[3,8],hn:-14,hl:3,dip:7,pump:1}),
  'Abs and thigh': P({ px:-7,py:4,pt:5,ct:-7,tw:8,cr:.05,sh:[6,3],u:[134,125],f:[258,247],w:[8,8],x:[25,3],y:[7,-1],kn:[7,0],hn:8,hl:4,dip:5,pump:1}),
  'Quad flex': P({ px:-9,py:4,pt:6,ct:-7,tw:-9,wide:1.03,sh:[-1,5],u:[38,47],f:[-70,-68],w:[-14,-14],x:[29,2],y:[7,-1],kn:[9,0],hn:16,hl:8,dip:4,pump:1}),
  'Double biceps, leg out': P({ px:8,py:4,pt:-5,ct:6,tw:-9,wide:1.04,sh:[2,6],u:[85,97],f:[198,212],w:[22,30],x:[3,29],y:[-1,7],kn:[0,8],hn:-22,hl:-5,pump:1}),
}

// Which muscles glow and which poses fit, by session label. Set by hand:
// sessions carry extra back lifts that shouldn't light the back up daily.
const DAYS: Record<string, { muscles: string[]; poses: string[] }> = {
  Arms: { muscles: ['biceps', 'triceps', 'forearms', 'side delts'], poses: ['Front double biceps', 'Single-arm biceps', 'Most muscular'] },
  'Chest & Back': { muscles: ['chest', 'lats', 'traps', 'front delts', 'side delts'], poses: ['Front lat spread', 'Most muscular', 'Front double biceps'] },
  Push: { muscles: ['chest', 'side delts', 'front delts', 'triceps', 'core', 'obliques'], poses: ['Most muscular', 'Hands-on-hips most muscular', 'Abs and thigh'] },
  Pull: { muscles: ['lats', 'traps', 'biceps', 'forearms', 'obliques', 'side delts'], poses: ['Front lat spread', 'Front double biceps', 'Single-arm biceps'] },
  'Legs A': { muscles: ['quads', 'adductors', 'calves', 'hip flexors'], poses: ['Quad flex', 'Abs and thigh', 'Double biceps, leg out'] },
  'Legs B': { muscles: ['quads', 'adductors', 'calves', 'hip flexors'], poses: ['Double biceps, leg out', 'Quad flex', 'Abs and thigh'] },
}
const OTHER = { muscles: [] as string[], poses: ['Front double biceps', 'Front lat spread', 'Most muscular'] }

// ---- Math ------------------------------------------------------------
const R = Math.PI / 180
const rot = (x: number, y: number, d: number): Pt => {
  const co = Math.cos(d * R), si = Math.sin(d * R)
  return [x * co - y * si, x * si + y * co]
}
const mix = (a: number, z: number, w: number) => a + (z - a) * w
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ss = (x: number) => { const q = clamp(x); return q * q * (3 - 2 * q) }

interface Skin {
  e: SVGPathElement; cmd: string[]; pts: Pt[]; cx: number; cy: number
  kind: Kind; far: boolean /* forearm or shin */; g: 1 | -1; m: string; face: number
}
interface Joints {
  Sp: Pt; Ep: Pt; Wp: Pt; Hp: Pt; Kp: Pt; Ap: Pt; up: Pt
  au: number; af: number; ah: number; ts: number; at: number; as: number; hp: number; sc: number
}

function parse(d: string): { cmd: string[]; pts: Pt[] } {
  const pts: Pt[] = []
  const cmd = (d.match(/[MLZ][^MLZ]*/g) ?? []).map(t => {
    if (t[0] === 'Z') return 'Z'
    const [x, y] = (t.slice(1).match(/-?[\d.]+/g) ?? []).map(Number)
    pts.push([x, y])
    return t[0]
  })
  return { cmd, pts }
}

export interface MuscleGuy {
  setDay(label: string): void
  /** 0–1, from the feet up. */
  setLevel(v: number, animate: boolean): Promise<void>
  /** A random pose for the day, never the same one twice running. */
  flex(): void
  rest(): void
  destroy(): void
}

export function createMuscleGuy(svg: SVGSVGElement, id: string): MuscleGuy {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const grad = (k: string) => `<linearGradient id="${id}-${k}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-200" y2="392"><stop class="mg-empty" offset="1"/><stop class="mg-${k}" offset="1"/></linearGradient>`
  const both = (kind: Kind, far: boolean, g: string) => [1, -1].map(s => `<g data-k="${kind}" data-far="${far ? 1 : ''}" data-s="${s}">${g}</g>`).join('')
  svg.style.setProperty('--mg-on', `url(#${id}-on)`)
  svg.style.setProperty('--mg-dim', `url(#${id}-dim)`)
  // Back to front.
  svg.innerHTML = `<defs>${grad('on')}${grad('dim')}</defs>${both('leg', false, thigh)}${both('leg', true, shin)}${both('torso', false, torso)}${both('arm', false, upper)}${both('arm', true, fore)}<g data-k="head" data-s="1">${head}</g>`

  const skin: Skin[] = [...svg.querySelectorAll<SVGPathElement>('g > path')].map(e => {
    const p = e.parentElement as unknown as SVGGElement
    const { cmd, pts } = parse(e.getAttribute('d') ?? '')
    const cl = e.classList
    return {
      e, cmd, pts,
      cx: pts.reduce((a, q) => a + q[0], 0) / pts.length, cy: pts.reduce((a, q) => a + q[1], 0) / pts.length,
      kind: p.dataset.k as Kind, far: !!p.dataset.far, g: p.dataset.s === '1' ? 1 : -1, m: e.dataset.m ?? '',
      face: cl.contains('mg-b') ? 0.15 : cl.contains('mg-h') ? 0.25 : 1,
    }
  })
  const stops = [...svg.querySelectorAll('stop')]

  let cur: Pose = { ...N }, vel: Pose = {}, lvl = 0, last = ''
  let run = 0, lrun = 0, day = OTHER, lit = new Set<string>()

  function draw(p: Pose) {
    cur = p
    const hx = p.px, hy = H[1] + p.py
    // Spine: a smooth curve from the pelvis angle to the chest angle; tw
    // turns the front of the body.
    const T = (x: number, y: number, depth?: number): [number, number, number] => {
      const q = H[1] - y, k = ss(q / 110), L = q * (1 - p.cr * ss(q / 60))
      const a = p.pt + (p.ct - p.pt) * Math.max(0, q) / 280, th = mix(p.pt, p.ct, k), t = p.tw * k * R
      const w = mix(1, p.wide, ss((q - 20) / 70)), z = depth ?? 24 * Math.sqrt(Math.max(0, 1 - (x / 62) ** 2))
      const o = rot(x * w * Math.cos(t) + z * Math.sin(t), 0, th)
      return [hx + L * Math.sin(a * R) + o[0], hy - L * Math.cos(a * R) + o[1], th]
    }
    const joints = (g: 1 | -1): Joints => {
      const n = g > 0 ? 'R' : 'L', v = (k: string) => p[k + n]
      const s0 = T(g * S[0], S[1], 0), up = rot(0, -v('sh'), s0[2]), Sp: Pt = [s0[0] + up[0], s0[1] + up[1]]
      const au = -g * v('u'), af = -g * v('f'), ah = af - g * v('w')
      const e = rot(g * (E[0] - S[0]), E[1] - S[1], au), Ep: Pt = [Sp[0] + e[0], Sp[1] + e[1]]
      const w = rot(g * (W[0] - E[0]), W[1] - E[1], af), Wp: Pt = [Ep[0] + w[0], Ep[1] + w[1]]
      // Feet are planted where the pose puts them; the leg is solved to reach.
      const h = T(g * H[0], H[1], 0), lift = Math.min(9, Math.abs(vel['x' + n] ?? 0) * 0.11)
      const Ap: Pt = [g * (A[0] + v('x')), A[1] + v('y') - lift]
      const t1 = -g * v('kn'), t2 = g * v('kn') * 1.1
      const k = rot(g * (K[0] - H[0]), K[1] - H[1], t1), z = rot(g * (A[0] - K[0]), A[1] - K[1], t2)
      const dx = k[0] + z[0], dy = k[1] + z[1], gx = Ap[0] - h[0], gy = Ap[1] - h[1]
      const sc = Math.hypot(gx, gy) / Math.hypot(dx, dy), q = (Math.atan2(gy, gx) - Math.atan2(dy, dx)) / R
      const kk = rot(k[0] * sc, k[1] * sc, q)
      return { Sp, Ep, Wp, up, au, af, ah, ts: s0[2], Hp: [h[0], h[1]], Kp: [h[0] + kk[0], h[1] + kk[1]], Ap, at: t1 + q, as: t2 + q, hp: h[2], sc }
    }
    const J = { '1': joints(1), '-1': joints(-1) }
    const bend = (n: string) => ss((p['f' + n] - p['u' + n] - 40) / 70)
    const peak = { '1': bend('R'), '-1': bend('L') }
    const neck = T(0, 54, 8)

    for (const o of skin) {
      const g = o.g, j = J[g], pm = o.m && lit.has(o.m) ? p.pump : 0, pk = peak[g] * (0.55 + 0.45 * p.pump)
      const about = (j0: Pt, r0: Pt, x: number, y: number, a: number, k = 1): Pt => {
        const v = rot(g * (x - r0[0]) * k, (y - r0[1]) * k, a)
        return [j0[0] + v[0], j0[1] + v[1]]
      }
      const place = (x0: number, y0: number): Pt => {
        let x = x0, y = y0
        if (pm) { x = o.cx + (x - o.cx) * (1 + 0.13 * pm); y = o.cy + (y - o.cy) * (1 + 0.04 * pm) }
        if (o.kind === 'torso') {
          // Raised shoulders pull the traps, upper chest and lats up with them.
          const r = T(g * x, y), f = ss((x - 8) / 42) * ss((122 - y) / 40)
          return [r[0] + j.up[0] * f, r[1] + j.up[1] * f]
        }
        if (o.kind === 'arm' && !o.far) {
          const hump = Math.sin(Math.PI * clamp((y - 100) / 48))
          if (o.m === 'biceps') x += pk * hump * (x > 58 ? 13 : 5)
          else if ((o.m === 'triceps' && x < 62) || (!o.m && x < 60)) x -= pk * hump * 6
          const e = E[1] - y
          if (e < 9) return about(j.Ep, E, x, y, mix(j.au, j.af, 0.5 * ss((9 - e) / 9)))
          return about(j.Sp, S, x, y, mix(mix(j.ts, j.au, 0.45), j.au, ss((y - S[1] + 14) / 34)))
        }
        if (o.kind === 'arm') {
          if (y > 203) return about(j.Wp, W, x, y, mix(j.af, j.ah, ss((y - 201) / 7)))
          return about(j.Ep, E, x, y, mix(j.au, j.af, 0.5 + 0.5 * ss((y - 140) / 14)))
        }
        if (o.kind === 'leg' && !o.far) {
          if (o.m === 'quads' && x > 34) x += pm * 2.5
          if (K[1] - y < 8) return about(j.Kp, K, x, y, mix(j.at, j.as, 0.5 * ss((y - K[1] + 8) / 8)), j.sc)
          return about(j.Hp, H, x, y, mix(mix(j.hp, j.at, 0.35), j.at, ss((y - H[1] + 6) / 40)), j.sc)
        }
        if (o.kind === 'leg') {
          if (y > 361) return about(j.Ap, A, x, y, mix(j.as, 0, ss((y - 361) / 10)))
          return about(j.Kp, K, x, y, mix(j.at, j.as, 0.5 + 0.5 * ss((y - K[1] + 4) / 14)), j.sc)
        }
        // Head: the neck stays rooted while the face turns across it.
        const hk = ss((56 - y) / 18), turn = Math.sin(p.hn * R) * hk
        const X = x * (1 - 0.12 * Math.abs(turn) * o.face) + turn * 9 * o.face * (1 - (x / 22) ** 2)
        const v = rot(X, y - 54, mix(neck[2], neck[2] * 0.3 + p.hl, hk))
        return [neck[0] + v[0] + turn * 3, neck[1] + v[1] + p.dip * mix(0.35, 1, hk)]
      }
      let i = 0
      o.e.setAttribute('d', o.cmd.map(k => {
        if (k === 'Z') return k
        const [x, y] = place(...o.pts[i++])
        return `${k}${x.toFixed(1)} ${y.toFixed(1)}`
      }).join(''))
    }
  }

  // Seconds each joint waits: feet and hips, chest, arms, then wrists and head.
  const LAG: Record<string, number> = { px: 0, py: 0, pt: 0.03, x: 0, y: 0, kn: 0.04, ct: 0.1, tw: 0.1, wide: 0.22, cr: 0.16, sh: 0.18, hn: 0.3, hl: 0.32, dip: 0.26, pump: 0.3 }
  // Forearms lead on the way up and trail on the way down, so arms stay in
  // close and never sweep past the screen edge.
  const ARM_UP: Record<string, number> = { f: 0.1, u: 0.2, w: 0.42 }
  const ARM_DOWN: Record<string, number> = { u: 0.02, f: 0.14, w: 0.1 }

  function play(keys: Key[], total: number, my: number) {
    const p = { ...cur }, hold = keys.find(q => q.hold)
    let t = 0, prev = performance.now()
    vel = Object.fromEntries(KEYS.map(k => [k, 0]))
    const step = (now: number) => {
      if (my !== run) return
      let dt = Math.max(0, Math.min(0.05, (now - prev) / 1000))
      prev = now
      const steps = Math.max(1, Math.ceil(dt / 0.008))
      dt /= steps
      for (let i = 0; i < steps; i++) {
        t += dt
        for (const k of KEYS) {
          const j = k in LAG ? k : k.slice(0, -1), arm = j in ARM_UP
          let to = 0, om = 0
          for (const q of keys) {
            if (t < q.t + (arm ? (q.up ? ARM_UP : ARM_DOWN)[j] : LAG[j])) continue
            to = q.p[k]; om = q.w * (j === 'w' || j === 'hn' ? 1.15 : arm ? 0.95 : 1)
          }
          if (!om) continue
          vel[k] += (om * om * (to - p[k]) - 1.72 * om * vel[k]) * dt
          p[k] += vel[k] * dt
        }
      }
      // Strain: a faint shake that builds and fades through the last squeeze.
      const x = hold?.hold ? clamp((t - hold.t) / hold.hold) : 0
      const s = Math.sin(x * Math.PI) * Math.sin(t * 46) * 0.5
      draw(s ? { ...p, pump: p.pump + s * 0.09, uR: p.uR + s * 0.5, uL: p.uL - s * 0.5, shR: p.shR + s * 0.4, shL: p.shL + s * 0.4 } : p)
      if (t < total) requestAnimationFrame(step)
      else { vel = {}; draw({ ...N }) }
    }
    requestAnimationFrame(step)
  }

  function flex() {
    const choices = day.poses.filter(x => x !== last)
    last = choices[Math.floor(Math.random() * choices.length)]
    const my = ++run, to = POSES[last]
    if (calm.matches) {
      draw(to)
      setTimeout(() => { if (my === run) draw({ ...N }) }, 2200)
      return
    }
    // Breathe in and load the legs; step into the pose; squeeze; ease off;
    // squeeze harder and hold; breathe out.
    const inhale: Pose = { ...N, py: 5, wide: 1.03, shR: 4, shL: 4, knR: 5, knL: 5, dip: -2, xR: to.xR * 0.35, xL: to.xL * 0.35, pt: -to.pt * 0.4, ct: -to.ct * 0.3 }
    const down: Pose = { ...N }
    for (const n of ['R', 'L']) {
      const high = to['f' + n] > 120
      inhale['u' + n] = high ? 6 : 9; inhale['f' + n] = high ? 40 : -6; inhale['w' + n] = high ? 10 : 0
      down['u' + n] = high ? 4 : 3; if (high) down['f' + n] = 26
    }
    const set: Pose = { ...to, pump: 0.35, wide: mix(1, to.wide, 0.5), shR: to.shR * 0.5, shL: to.shL * 0.5, dip: to.dip * 0.5, cr: to.cr * 0.4 }
    const ease: Pose = { ...to, pump: 0.6, wide: mix(1, to.wide, 0.75), shR: to.shR * 0.75, shL: to.shL * 0.75, uR: to.uR - 2, uL: to.uL - 2 }
    const more: Pose = { ...to, pump: 1.25, ct: to.ct * 1.15, shR: to.shR * 1.1, shL: to.shL * 1.1 }
    play([
      { t: 0, p: inhale, w: 8, up: true }, { t: 0.42, p: set, w: 6.2, up: true }, { t: 1.45, p: to, w: 9, up: true },
      { t: 2.45, p: ease, w: 7, up: true }, { t: 2.8, p: more, w: 9, up: true, hold: 1.1 }, { t: 4, p: down, w: 5.6 }, { t: 4.75, p: N, w: 6 },
    ], 6.1, my)
  }

  function level(v: number) {
    lvl = v
    // Full means full everywhere, raised fists included.
    const o = v >= 0.999 ? 0 : (592 - v * 400) / 592
    for (const e of stops) e.setAttribute('offset', o.toFixed(4))
  }

  draw({ ...N })
  level(0)

  return {
    setDay(label) {
      day = DAYS[label] ?? OTHER
      lit = new Set(day.muscles)
      for (const o of skin) if (o.m) o.e.classList.toggle('is-lit', lit.has(o.m))
    },
    setLevel(v, animate) {
      const my = ++lrun
      if (!animate || calm.matches || v === lvl) { level(v); return Promise.resolve() }
      return new Promise(ok => {
        const a = lvl, t0 = performance.now()
        const step = (t: number) => {
          if (my !== lrun) return
          const x = clamp((t - t0) / 600)
          level(a + (v - a) * (1 - (1 - x) ** 3))
          if (x < 1) requestAnimationFrame(step)
          else ok()
        }
        requestAnimationFrame(step)
      })
    },
    flex,
    rest() { run++; vel = {}; draw({ ...N }) },
    destroy() { run++; lrun++; svg.innerHTML = '' },
  }
}
