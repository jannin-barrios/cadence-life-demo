import type { ReactNode } from 'react'
import type { ExerciseKey } from '../../domain/workout/library'

/**
 * A dancer drawn from the angles of her joints, so every pose has the same body and the shape is the one of the real movement.
 * Angles are in degrees: 0 points right, 90 up, 180 left, 270 down. Each limb starts where the one before it ends.
 */
type Limb = [first: number, second: number, end?: number] // thigh, shin and foot, or upper arm and forearm
type Pose = {
  torso: number // from the hips to the shoulders
  bend?: number // how much the back rounds, to one side or the other
  head?: number // from the shoulders to the head. The torso's own angle when it is missing
  arms: [near: Limb, far: Limb]
  legs: [near: Limb, far: Limb]
  lift?: number // how far from the floor. 0 = the lowest point touches it
  face?: 'front'
}
const SIZE = { torso: 38, neck: 13, head: 8.5, upper: 18, fore: 17, thigh: 25, shin: 25, foot: 8 }
type Point = [number, number]
const from = ([x, y]: Point, angle: number, length: number): Point => [x + Math.cos((angle * Math.PI) / 180) * length, y - Math.sin((angle * Math.PI) / 180) * length]

export const GROUND = 118
function skeleton(pose: Pose, x: number) {
  const hip: Point = [0, 0]
  const shoulder = from(hip, pose.torso, SIZE.torso)
  const limb = (start: Point, [a, b, c]: Limb, sizes: [number, number, number]) => { const mid = from(start, a, sizes[0]); const end = from(mid, b, sizes[1]); return [start, mid, end, from(end, c ?? b, c === undefined ? 0 : sizes[2])] as Point[] }
  const arms = pose.arms.map((arm) => limb(shoulder, arm, [SIZE.upper, SIZE.fore, 0]))
  const legs = pose.legs.map((leg) => limb(hip, leg, [SIZE.thigh, SIZE.shin, SIZE.foot]))
  const head = from(shoulder, pose.head ?? pose.torso, SIZE.neck)
  const all = [hip, shoulder, ...arms.flat(), ...legs.flat()]
  const [low, left, right] = [Math.max(...all.map((p) => p[1]), head[1] + 4), Math.min(...all.map((p) => p[0]), head[0]), Math.max(...all.map((p) => p[0]), head[0])]
  const move = ([px, py]: Point): Point => [px - (left + right) / 2 + x, py - low + GROUND - 4 - (pose.lift ?? 0)]
  return { hip: move(hip), shoulder: move(shoulder), head: move(head), arms: arms.map((a) => a.map(move)), legs: legs.map((l) => l.map(move)) }
}
const d = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')

export function Dancer({ pose, x }: { pose: Pose; x: number }) {
  const s = skeleton(pose, x)
  const [mx, my] = [(s.hip[0] + s.shoulder[0]) / 2, (s.hip[1] + s.shoulder[1]) / 2]
  const mid = from([mx, my], pose.torso + 90, pose.bend ?? 0)
  const torso = `M${s.hip.map((n) => n.toFixed(1)).join(' ')}Q${mid.map((n) => n.toFixed(1)).join(' ')} ${s.shoulder.map((n) => n.toFixed(1)).join(' ')}`
  const leg = (points: Point[], far?: boolean) => <g key={far ? 'far' : 'near'} className={far ? 'far' : undefined}><path className="foot" d={d(points.slice(2))} /><path className="leg" d={d(points.slice(0, 3))} /></g>
  const angle = pose.head ?? pose.torso
  const bun = from(s.head, pose.face === 'front' ? 90 : angle + (Math.cos((angle * Math.PI) / 180) > 0.4 ? 40 : 55), SIZE.head + 2.5)
  return (
    <g className="dancer">
      <path className="arm far" d={d(s.arms[1]!)} />
      {leg(s.legs[1]!, true)}
      <path className="body" d={torso} />
      {leg(s.legs[0]!)}
      <path className="neck" d={d([s.shoulder, s.head])} />
      <circle className="bun" cx={bun[0]} cy={bun[1]} r="4.6" />
      <circle className="head" cx={s.head[0]} cy={s.head[1]} r={SIZE.head} />
      <path className="arm" d={d(s.arms[0]!)} />
    </g>
  )
}

const DOWN: Limb = [270, 270]
const STAND: Limb = [270, 270, 0]
const ALL_FOURS = { arms: [DOWN, DOWN], legs: [[270, 180, 180], [270, 180, 180]] } satisfies Pick<Pose, 'arms' | 'legs'>
const ROUND: Pose['arms'] = [[305, 345], [235, 195]] // rounded in front, seen from the front

type Scene = { poses: [Pose] | [Pose, Pose]; caption: [string] | [string, string]; extra?: ReactNode; mat?: boolean; wide?: boolean }
const wall = (x: number) => <path className="prop" d={`M${x} 22V${GROUND}`} />
const turn = (x: number) => <path className="arrow" d={`M${x - 24} ${GROUND + 5}c10 9 38 9 48 0m-8-1 8 1-2 8`} />

/** Where each movement begins and where it goes. */
const SCENES: Record<ExerciseKey | 'run' | 'walk', Scene> = {
  'cat-cow': { mat: true, caption: ['Round', 'Open'], poses: [{ torso: 2, bend: 15, head: 300, ...ALL_FOURS }, { torso: 2, bend: -13, head: 42, ...ALL_FOURS }] },
  'dead-bug': { mat: true, wide: true, caption: ['Start', 'Reach away'], poses: [{ torso: 180, arms: [[88, 88], [94, 94]], legs: [[90, 0, 60], [94, 4, 60]] }, { torso: 180, arms: [[88, 88], [160, 160]], legs: [[90, 0, 60], [14, 8, 60]] }] },
  plank: { mat: true, caption: ['One long line'], poses: [{ torso: 9, head: 4, arms: [[270, 0], [268, 4]], legs: [[189, 189, 280], [191, 191, 280]] }] },
  'side-plank': { mat: true, caption: ['Hips high, chest open'], poses: [{ torso: 24, head: 24, arms: [[92, 90], [272, 0]], legs: [[204, 204, 250], [207, 207, 250]] }] },
  bridge: { mat: true, caption: ['Start', 'Lift'], poses: [{ torso: 180, arms: [[352, 352], [352, 352]], legs: [[52, 292, 0], [58, 286, 0]] }, { torso: 206, head: 182, arms: [[0, 0], [0, 0]], legs: [[16, 275, 0], [20, 270, 0]] }] },
  'single-leg-bridge': { mat: true, wide: true, caption: ['Start', 'Lift, hips level'], poses: [{ torso: 180, arms: [[352, 352], [352, 352]], legs: [[52, 292, 0], [30, 30, 50]] }, { torso: 206, head: 182, arms: [[0, 0], [0, 0]], legs: [[16, 275, 0], [22, 22, 40]] }] },
  'leg-lower': { mat: true, wide: true, caption: ['Legs up', 'Lower slowly, back down'], poses: [{ torso: 180, arms: [[352, 352], [352, 352]], legs: [[88, 84, 80], [92, 88, 84]] }, { torso: 180, arms: [[352, 352], [352, 352]], legs: [[34, 28, 26], [38, 32, 30]] }] },
  'split-squat': { caption: ['One long step', 'Straight down'], poses: [{ torso: 90, arms: [[290, 60], [285, 65]], legs: [[298, 280, 0], [245, 238, 320]] }, { torso: 88, arms: [[290, 60], [285, 65]], legs: [[352, 268, 0], [262, 192, 275]] }] },
  brace: { mat: true, wide: true, caption: ['Breathe in', 'Belly in, back down'], poses: [{ torso: 180, bend: -4, arms: [[8, 24], [352, 352]], legs: [[52, 292, 0], [58, 286, 0]] }, { torso: 180, bend: 3, arms: [[8, 24], [352, 352]], legs: [[56, 292, 0], [62, 286, 0]] }] },
  'reverse-crunch': { mat: true, wide: true, caption: ['Knees above hips', 'Curl your tailbone up'], poses: [{ torso: 180, arms: [[352, 352], [352, 352]], legs: [[90, 0, 40], [94, 4, 44]] }, { torso: 207, bend: -5, head: 182, arms: [[2, 2], [2, 2]], legs: [[122, 32, 60], [126, 36, 64]] }] },
  'slow-curl': { mat: true, wide: true, caption: ['Down', 'Ribs towards hips'], poses: [{ torso: 180, arms: [[128, 212], [124, 208]], legs: [[52, 292, 0], [58, 286, 0]] }, { torso: 158, bend: 8, head: 136, arms: [[104, 190], [100, 186]], legs: [[52, 292, 0], [58, 286, 0]] }] },
  'tuck-up': { mat: true, wide: true, caption: ['Long', 'Chest and knees together'], poses: [{ torso: 176, head: 168, arms: [[170, 170], [172, 172]], legs: [[8, 8, 10], [10, 10, 12]] }, { torso: 118, bend: 5, head: 104, arms: [[338, 350], [342, 354]], legs: [[62, 336, 10], [66, 340, 14]] }] },
  'side-plank-turn': { mat: true, wide: true, caption: ['Open', 'Reach under and turn'], poses: [{ torso: 24, head: 24, arms: [[92, 90], [272, 0]], legs: [[204, 204, 250], [207, 207, 250]] }, { torso: 24, bend: 5, head: 8, arms: [[238, 205], [272, 0]], legs: [[204, 204, 250], [207, 207, 250]] }] },
  'shoulder-taps': { mat: true, wide: true, caption: ['High plank', 'Tap, hips still'], poses: [{ torso: 16, head: 12, arms: [[270, 270], [268, 268]], legs: [[196, 196, 285], [198, 198, 285]] }, { torso: 16, head: 12, arms: [[236, 66], [270, 270]], legs: [[196, 196, 285], [198, 198, 285]] }] },
  'plank-drag': { mat: true, wide: true, extra: <><rect className="prop" x="92" y={GROUND - 15} width="17" height="14" rx="4" /><rect className="prop" x="200" y={GROUND - 15} width="17" height="14" rx="4" /></>, caption: ['Reach across', 'Pull it to the other side'], poses: [{ torso: 16, head: 12, arms: [[300, 285], [270, 270]], legs: [[196, 196, 285], [198, 198, 285]] }, { torso: 16, head: 12, arms: [[246, 258], [270, 270]], legs: [[196, 196, 285], [198, 198, 285]] }] },
  'hollow-long': { mat: true, wide: true, caption: ['One long, shallow curve'], poses: [{ torso: 160, bend: 6, head: 142, arms: [[10, 10], [12, 12]], legs: [[20, 18, 14], [23, 21, 17]] }] },
  'bird-dog': { mat: true, wide: true, caption: ['Start', 'Make yourself long'], poses: [{ torso: 2, ...ALL_FOURS }, { torso: 2, head: 10, arms: [[8, 8], [270, 270]], legs: [[270, 180, 180], [178, 178, 190]] }] },
  'leg-lift': { extra: wall(66), caption: ['Toes on the floor', 'A low lift'], poses: [{ torso: 90, arms: [[330, 10], [330, 10]], legs: [[250, 250, 300], STAND] }, { torso: 84, arms: [[325, 15], [325, 15]], legs: [[222, 222, 228], STAND] }] },
  rise: { caption: ['Flat', 'Up'], poses: [{ torso: 90, arms: [[48, 112], [132, 68]], legs: [[268, 268, 0], [272, 272, 180]], face: 'front' }, { torso: 90, arms: [[48, 112], [132, 68]], legs: [[268, 268, 285], [272, 272, 255]], face: 'front' }] },
  'hip-stretch': { mat: true, caption: ['Tall', 'Forward'], poses: [{ torso: 90, arms: [[290, 300], [280, 300]], legs: [[0, 270, 0], [270, 180, 180]] }, { torso: 92, arms: [[285, 310], [275, 310]], legs: [[352, 285, 0], [236, 184, 180]] }] },
  'wrist-rocks': { mat: true, caption: ['Hands under shoulders', 'Rock forward'], poses: [{ torso: 2, ...ALL_FOURS }, { torso: 356, arms: [[252, 252], [252, 252]], legs: [[290, 180, 180], [290, 180, 180]] }] },
  'ankle-rocks': { extra: wall(71), caption: ['Start', 'Knee to the wall'], poses: [{ torso: 90, arms: [[325, 20], [330, 25]], legs: [[300, 268, 0], [255, 238, 320]] }, { torso: 88, arms: [[330, 40], [335, 45]], legs: [[318, 240, 0], [252, 225, 315]] }] },
  'leg-balance': { caption: ['Tall and quiet'], poses: [{ torso: 90, arms: [[340, 350], [200, 190]], legs: [[318, 262, 330], STAND] }] },
  'calf-raise': { extra: wall(68), caption: ['Flat', 'Straight up'], poses: [{ torso: 90, arms: [[325, 20], [330, 20]], legs: [STAND, [285, 215, 260]] }, { torso: 90, arms: [[320, 15], [325, 15]], legs: [[270, 270, 300], [285, 215, 260]] }] },
  passe: { caption: ['Foot to the knee'], poses: [{ torso: 90, arms: ROUND, legs: [[328, 206, 215], [270, 270, 180]], face: 'front' }] },
  spotting: { extra: <><circle className="mark" cx="104" cy="34" r="4" /><path className="sight" d="M64 38 98 34M142 38 110 34" /></>, caption: ['Body turns, eyes stay', 'Head comes last'], poses: [{ torso: 90, arms: ROUND, legs: [[277, 268, 0], [263, 272, 180]], face: 'front' }, { torso: 90, arms: [[300, 20], [290, 10]], legs: [[275, 270, 180], [265, 270, 180]] }] },
  'quarter-turns': { caption: ['Prepare', 'Turn a quarter, stop'], poses: [{ torso: 90, arms: [[340, 340], [190, 200]], legs: [[305, 250, 0], [245, 268, 350]] }, { torso: 90, arms: ROUND, legs: [[328, 206, 215], [270, 270, 285]], face: 'front' }] },
  'hip-hinge': { wide: true, caption: ['Tall', 'Fold from the hip'], poses: [{ torso: 90, arms: [[285, 275], [265, 270]], legs: [[262, 240, 300], STAND] }, { torso: 14, head: 14, arms: [[270, 270], [268, 268]], legs: [[186, 184, 260], [276, 268, 0]] }] },
  hollow: { mat: true, caption: ['Lower back stays down'], poses: [{ torso: 158, bend: 5, head: 132, arms: [[12, 12], [14, 14]], legs: [[62, 352, 20], [66, 356, 20]] }] },
  pike: { mat: true, wide: true, caption: ['High plank', 'Hips up and back'], poses: [{ torso: 16, head: 12, arms: [[270, 270], [268, 268]], legs: [[196, 196, 285], [198, 198, 285]] }, { torso: 318, head: 300, arms: [[318, 318], [320, 320]], legs: [[240, 240, 320], [243, 243, 320]] }] },
  'calf-stretch': { extra: wall(142), caption: ['Back heel down'], poses: [{ torso: 74, arms: [[5, 25], [10, 30]], legs: [[308, 262, 0], [236, 236, 0]] }] },
  run: { caption: ['Run'], poses: [{ torso: 80, arms: [[232, 335], [300, 35]], legs: [[332, 262, 330], [248, 182, 250]], lift: 5 }] },
  walk: { caption: ['Walk'], poses: [{ torso: 88, arms: [[255, 280], [288, 310]], legs: [[292, 282, 10], [255, 240, 310]] }] },
}

/** Decorative beside the written steps: what it shows is also said in words. */
export function Figure({ of, label }: { of: ExerciseKey | 'run' | 'walk'; label?: string }) {
  const { poses, caption, extra, mat, wide } = SCENES[of]
  const isPair = poses.length === 2
  const width = wide ? 276 : 208
  const at = isPair ? [width / 4, (width * 3) / 4] : [width / 2]
  const top = mat ? (of === 'side-plank' || of === 'hip-stretch' ? 14 : 34) : -22
  return (
    <figure className="exercise-figure">
      <svg viewBox={`0 ${top} ${width} ${134 - top}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <path className={mat ? 'mat' : 'floor'} d={mat ? `M6 ${GROUND + 1}H${width - 6}` : `M14 ${GROUND}H${width - 14}`} />
        {isPair && (of === 'leg-lift' || of === 'ankle-rocks' || of === 'calf-raise') ? <>{extra}<g transform="translate(104 0)">{extra}</g></> : extra}
        {of === 'quarter-turns' && turn(at[1]!)}
        {of === 'spotting' && turn(at[0]!)}
        {poses.map((pose, i) => <Dancer key={i} pose={pose!} x={at[i]! - (extra && isPair && of !== 'spotting' ? 12 : 0)} />)}
      </svg>
      <figcaption>{caption.map((text) => <span key={text}>{text}</span>)}</figcaption>
    </figure>
  )
}
export const FIGURES = Object.keys(SCENES) as (keyof typeof SCENES)[]
