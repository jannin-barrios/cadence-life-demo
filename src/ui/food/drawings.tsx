import type { ReactNode } from 'react'
import type { FoodsById, Recipe } from '../../domain/food/food'

/**
 * Drawings of real dishes in the colours of the app. Each class is a fill: w white, c cream, l light violet, m middle violet,
 * v violet, d deep violet, a aqua, s soft aqua. `line` has no fill. The outline comes from food.css.
 * They are drawn in a box of 160 by 100, with everything important in the middle 100, which is always whole. A wide place shows the sides too.
 */
type At = { x?: number; y?: number; turn?: number; size?: number }
const Put = ({ x = 0, y = 0, turn = 0, size = 1, children }: At & { children: ReactNode }) => <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>{children}</g>

// ---- Single things, drawn around 0,0 ----
const Leaf = (at: At) => <Put {...at}><path className="a" d="M-9 5C-9-5 0-9 10-8 10 3 3 9-9 5Z" /><path className="line thin" d="M-9 5 4-3" /></Put>
const Egg = (at: At) => <Put {...at}><path className="w" d="M0-13c8 0 11 9 11 15a11 11 0 0 1-22 0c0-6 3-15 11-15Z" /><circle className="a" cy="2" r="5.5" /></Put>
const FriedEgg = (at: At) => <Put {...at}><path className="w" d="M-14-3c2-9 11-11 17-8 8 0 14 5 12 12 1 8-8 12-15 10-8 3-17-4-14-14Z" /><circle className="a" cx="1" cy="0" r="6" /></Put>
const Tomato = (at: At) => <Put {...at}><circle className="v" r="8" /><path className="line pale" d="M0-5v10M-5 0H5" /></Put>
const Berry = (at: At) => <Put {...at}><circle className="v" r="5.5" /><circle className="w none" cx="-1.5" cy="-1.5" r="1.3" /></Put>
const Lemon = (at: At) => <Put {...at}><circle className="s" r="8" /><path className="line thin" d="M0-6V6M-5.5-3 5.5 3M-5.5 3 5.5-3" /></Put>
const Shrimp = (at: At) => <Put {...at}><path className="m" d="M9-9C-4-14-14-5-12 5c2 9 13 11 17 4-7 1-9-4-7-8 2-3 7-3 11-1 4-1 3-7 0-9Z" /><path className="line thin" d="M-11-1l6 2M-7-8l4 6M1-11l0 7" /><path className="a" d="M5 9l7 1-2-7Z" /></Put>
const Fish = (at: At) => <Put {...at}><path className="m" d="M-28 0C-18-16 6-17 18-3l13-10c-3 9-3 17 0 26L18 3C6 17-18 16-28 0Z" /><path className="line pale" d="M-9-11c5 7 5 15 0 22M2-6c3 4 3 8 0 12" /><circle className="w" cx="-18" cy="-2" r="2.2" /></Put>
const Fillet = (at: At) => <Put {...at}><path className="m" d="M-29 5c-1-10 9-16 25-16 15 0 31 4 33 11 2 8-12 12-29 12-15 0-28 1-29-7Z" /><path className="line pale" d="M-17-6c5 4 5 10 1 15M-4-9c6 5 6 13 2 18M10-8c5 4 5 11 2 16" /></Put>
const Drumstick = (at: At) => <Put {...at}><path className="w" d="M12 6l14 9c4-3 8 1 6 5 2 4-3 8-7 4L9 14Z" /><path className="m" d="M-24-4c0-12 14-17 26-11 11 6 15 17 11 22-5 6-15 7-24 3-8-3-13-7-13-14Z" /><path className="line pale" d="M-15-6c2-5 8-7 13-6" /></Put>
const Slices = (at: At) => <Put {...at}>{[-20, -8, 4, 16].map((x) => <path key={x} className="m" transform={`translate(${x} 0)`} d="M-7 8C-9-4-4-12 4-12c7 0 8 7 5 16-2 6-14 9-16 4Z" />)}</Put>
const Steak = (at: At) => <Put {...at}>{[-19, -6, 7, 20].map((x, i) => <path key={x} className={i % 2 ? 'm' : 'v'} transform={`translate(${x} ${i % 2 ? 2 : -1}) rotate(12)`} d="M-6-13c5-3 11-1 11 5v14c0 6-10 8-12 2Z" />)}</Put>
const Tofu = (at: At) => <Put {...at}><path className="w" d="M-7-4 0-8l8 4v9l-8 4-7-4Z" /><path className="line thin" d="M-7-4 1 0l7-4M1 0v9" /></Put>
const Pod = (at: At) => <Put {...at}><path className="a" d="M-20 2c4-8 9-6 12-7 4-3 8-2 11 0 5-2 10 0 17-1-3 9-9 10-14 10-4 3-8 3-11 1-6 2-10 1-15-3Z" /><circle className="s" cx="-7" cy="1" r="3.6" /><circle className="s" cx="2" cy="1" r="3.6" /><circle className="s" cx="11" cy="0" r="3" /></Put>
const Tree = (at: At) => <Put {...at}><path className="s" d="M-4 3h8l-1 12h-6Z" /><path className="a" d="M-13 3c-5-5-1-11 4-10 1-6 9-8 12-3 6-2 11 3 8 8 3 4-1 7-5 6-6 2-14 2-19-1Z" /></Put>
const Chunk = (at: At) => <Put {...at}><path className="c" d="M-9 3c-2-7 4-11 10-9 7 0 10 6 7 11-4 5-15 5-17-2Z" /><path className="line thin" d="M-3-1c2-2 5-2 7 0" /></Put>
const Coin = (at: At) => <Put {...at}><circle className="m" r="6.5" /><circle className="line pale" r="3" /></Put>
const Round = (at: At) => <Put {...at}><circle className="a" r="8.5" /><circle className="s" r="6" /><path className="line thin" d="M0-3v2M-3 2l1-1M3 2 2 1" /></Put>
const Pea = (at: At) => <Put {...at}><circle className="c" r="4.5" /><path className="line thin" d="M-1-3c2 1 2 3 1 5" /></Put>
const Bean = (at: At) => <Put {...at}><path className="v" d="M-6 1c-1-6 6-7 9-4 5 0 5 7 0 7-4 0-8 2-9-3Z" /></Put>
const Beans = (at: At) => <Put {...at}><path className="stick" d="M-14-6 11-8M-15 0l27-1M-12 6l24 1" /></Put>
const Strips = (at: At) => <Put {...at}><path className="m" d="M-13-7c6-5 8 1 14-2l1 5c-7 3-9-1-14 2Z" /><path className="a" d="M-9 4c6-5 9 1 17-3l1 5c-8 4-11-1-17 3Z" /></Put>
const Mound = (at: At) => <Put {...at}><path className="w" d="M-17 8c-3-10 6-18 17-17 12-1 20 7 17 17-8 4-27 4-34 0Z" /><path className="grain" d="M-8 2l3-2M0-4l3 1M7 2l2-3M-3 5h3M-9-4l2-1M9-3l2 1" /></Put>
const Disc = (at: At) => <Put {...at}><circle className="c" r="13" /><path className="line thin" d="M-7-5l4-2M1-8l5 2M-8 3l4 3M2 4l6-1" /></Put>
const Bow = (at: At) => <Put {...at}><path className="c" d="M-12-8-2-3h4l10-5v16L2 3h-4l-10 5Z" /><path className="line thin" d="M-2-3v6M2-3v6" /></Put>
const Dumpling = (at: At) => <Put {...at}><path className="c" d="M-20 9C-19-6-9-13 0-13S19-6 20 9c-12 5-28 5-40 0Z" /><path className="line thin" d="M-13-2l5 5M-6-8l3 7M2-10v7M9-7l-3 6M15-1l-5 4" /></Put>
const Nut = (at: At) => <Put {...at}><path className="m" d="M-6 2c-1-6 3-9 6-9s7 3 6 9c-2 5-10 5-12 0Z" /><path className="line pale" d="M0-5v9" /></Put>
const Strawberry = (at: At) => <Put {...at}><path className="v" d="M0 15C-12 8-15-3-10-8c5-4 15-4 20 0 5 5 2 16-10 23Z" /><path className="a" d="M-10-9l5-2-1-4 6 3 6-3-1 4 5 2-6 4-4-2-4 2Z" /><path className="seed" d="M-5 0v1M2-1v1M6 3v1M-1 6v1" /></Put>
const Apple = (at: At) => <Put {...at}><path className="v" d="M0-12c6-6 20-4 20 10 0 13-9 22-15 22-3 0-3-1-5-1s-2 1-5 1c-6 0-15-9-15-22 0-14 14-16 20-10Z" /><path className="line" d="M0-12c0-5 1-8 4-10" /><Leaf x={10} y={-20} size={0.7} /></Put>
const Steam = () => <path className="steam" d="M68 22c-4-5 4-8 0-14M80 20c-4-5 4-8 0-14M92 22c-4-5 4-8 0-14" />

// ---- Dishes and cutlery ----
const Plate = ({ children }: { children?: ReactNode }) => <><circle className="w" cx="80" cy="50" r="43" /><circle className="line rim" cx="80" cy="50" r="35" />{children}</>
/** Seen from the side, with its filling behind the edge. */
const Bowl = ({ children, tone = 'v' }: { children: ReactNode; tone?: string }) => <>{children}<path className={tone} d="M37 50h86c0 25-15 38-31 39H68C52 88 37 75 37 50Z" /><path className="line pale" d="M47 62c3 9 8 14 15 17" /></>
/** Seen from above, for what has a sauce. */
const Pot = ({ children, sauce = 'l' }: { children: ReactNode; sauce?: string }) => <><circle className="v" cx="80" cy="50" r="42" /><circle className={sauce} cx="80" cy="50" r="34" />{children}</>
const Fork = (at: At) => <Put {...at}><path className="line" d="M0 32V-6M-5-22v10c0 4 2 6 5 6s5-2 5-6v-10M0-22v14" /></Put>
const Sticks = (at: At) => <Put {...at}><path className="line" d="M-34 0h70M-34 6 36 3" /></Put>
const Toast = ({ children }: { children: ReactNode }) => <><path className="m" d="M45 41c-9-6-6-23 9-23h52c15 0 18 17 9 23v39c0 4-2 6-6 6H51c-4 0-6-2-6-6Z" /><path className="c" d="M52 39c-8-5-5-14 4-14h48c9 0 12 9 4 14v36c0 3-1 4-4 4H56c-3 0-4-1-4-4Z" />{children}</>
const Taco = (at: At) => <Put {...at}><path className="a" d="M-24-2c-1-8 6-9 8-13 5 2 7-4 12-4s6 3 10 3 6 4 10 5 9 5 8 11Z" /><circle className="v" cx="-10" cy="-10" r="4.5" /><circle className="m" cx="4" cy="-13" r="5" /><circle className="v" cx="15" cy="-7" r="4" /><path className="c" d="M-28 14C-27-3-14-10 0-10s27 7 28 24c-1 4-55 4-56 0Z" /><path className="line thin" d="M-14 4l3-3M2 0l4 1M12 7l3-2M-4 9h3" /></Put>
const Cup = ({ children, tone }: { children?: ReactNode; tone: string }) => <><path className="s" d="M57 18h46l-6 70H63Z" /><path className={tone} d="M59 36c7-5 13 3 21 0s14-4 21 0l-5 49H64Z" />{children}</>

const SIDES: [RegExp, (at: At) => ReactNode][] = [
  [/rice|quinoa|arroz/i, Mound], [/potato|papa/i, (at) => <Put {...at}><Chunk x={-9} y={3} /><Chunk x={8} y={5} turn={30} /><Chunk x={0} y={-8} turn={-20} /></Put>], [/arepa/i, Disc],
  [/green bean/i, Beans], [/broccoli/i, (at) => <Put {...at}><Tree x={-9} y={-2} size={0.85} /><Tree x={9} y={1} size={0.85} /></Put>], [/edamame/i, (at) => <Put {...at}><Pod y={-5} size={0.75} /><Pod y={7} turn={14} size={0.75} /></Put>],
  [/pepper/i, Strips], [/cucumber/i, (at) => <Put {...at}><Round x={-8} /><Round x={7} y={-4} /><Round x={5} y={9} /></Put>], [/carrot/i, (at) => <Put {...at}><Coin x={-8} /><Coin x={6} y={-5} /><Coin x={5} y={8} /></Put>],
  [/tomato|hogao/i, (at) => <Put {...at}><Tomato x={-7} y={2} size={0.8} /><Tomato x={8} y={-3} size={0.8} /></Put>], [/spinach|salad|cabbage|lettuce|ensalada/i, (at) => <Put {...at}><Leaf x={-7} /><Leaf x={7} y={-3} turn={40} /><Leaf x={3} y={8} turn={-20} /></Put>], [/courgette/i, Strips],
]
/** The main thing at the top of the plate, and the first two things it comes with below. */
const plateOf = (Main: (at: At) => ReactNode) => (name: string) => {
  const found = SIDES.filter(([word]) => word.test(name)).sort((a, b) => name.search(a[0]) - name.search(b[0])).slice(0, 2).map(([, draw]) => draw)
  if (found.length === 0) return <Plate>{Main({ x: 80, y: 50, size: 1.05 })}<Leaf x={101} y={72} size={0.9} /><Lemon x={60} y={72} size={0.9} /></Plate>
  const [first, second] = found
  return <Plate>{Main({ x: 80, y: 34, size: 0.9 })}{second ? <>{first!({ x: 62, y: 66, size: 0.95 })}{second({ x: 98, y: 66, size: 0.95 })}</> : <>{first!({ x: 74, y: 67, size: 1.1 })}<Leaf x={104} y={62} /></>}</Plate>
}

const DISHES = {
  spaghetti: () => <Plate><path className="c" d="M52 53c-1-17 12-27 28-27s29 10 28 25c0 15-12 25-29 25-15 0-26-9-27-23Z" /><path className="strand" d="M57 55c0-14 10-23 23-23s23 8 23 19-9 20-22 20-19-8-19-17 8-16 18-16 16 6 16 13-7 13-15 13-12-5-12-10 5-9 11-9 9 3 9 7-4 6-8 5" /><path className="strand" d="M53 45c4-10 12-16 22-18M107 58c-3 9-11 16-22 18" /><Leaf x={92} y={34} size={0.9} /><Leaf x={62} y={69} turn={-40} size={0.8} /><path className="seed dark" d="M70 40v1M96 60v1M76 68v1M64 50v1M88 47v1" /><Fork x={122} y={52} turn={14} /></Plate>,
  gnocchi: () => <Plate><path className="m" d="M50 52c-2-16 12-26 30-26s32 9 31 25-14 25-32 25-28-9-29-24Z" />{[[62, 44, 20], [79, 36, -15], [97, 44, 35], [68, 60, -30], [86, 53, 10], [98, 63, -20], [81, 69, 5]].map(([x, y, turn]) => <Put key={`${x}${y}`} x={x} y={y} turn={turn}><ellipse className="c" rx="9.5" ry="6.5" /><path className="line thin" d="M-4-4c1 3 1 6 0 8M0-5c1 3 1 7 0 10M4-4c1 3 1 6 0 8" /></Put>)}<Leaf x={71} y={50} size={0.7} /><Leaf x={95} y={54} turn={60} size={0.7} /></Plate>,
  pastaSalad: () => <Bowl tone="v"><Leaf x={48} y={42} turn={-30} size={1.3} /><Leaf x={112} y={40} turn={30} size={1.3} /><Bow x={62} y={36} turn={-18} /><Bow x={98} y={34} turn={22} /><Bow x={80} y={22} turn={6} /><Tomato x={80} y={41} /><circle className="w" cx="103" cy="48" r="6" /><circle className="w" cx="64" cy="22" r="5" /></Bowl>,
  noodles: () => <><path className="strand thick" d="M66 48V20M73 48V16M80 48V15M87 48V16M94 48V20" /><Sticks x={82} y={13} turn={-8} /><Bowl><path className="c" d="M42 50c4-12 14-14 20-12 6-5 14-4 18 0 7-5 14-4 19 0 8-1 16 3 19 12Z" /><path className="strand" d="M48 48c5-8 12-8 17-2M66 46c5-7 11-7 15 0M84 46c5-7 11-7 15 0" /><Tofu x={104} y={40} size={0.9} /><Coin x={54} y={42} size={0.9} /></Bowl></>,
  oats: () => <Pot sauce="c"><path className="grain" d="M60 60l3-2M68 70l3 1M88 70l3-2M98 58l2 2M62 44l3 1M80 74h3M100 48l-2-2" />{[-24, -8, 8, 24].map((turn) => <path key={turn} className="s" transform={`rotate(${turn} 80 62)`} d="M74 30c4-4 9-4 12 0 1 8-1 15-6 19-5-4-7-11-6-19Z" />)}<Nut x={62} y={60} /><Nut x={98} y={62} turn={40} /><Nut x={80} y={66} turn={-30} /></Pot>,
  soup: () => <><Pot sauce="m"><path className="swirl" d="M60 50c2-13 18-18 28-10s8 22-5 24-18-10-9-15 14 3 9 7" /><Leaf x={96} y={62} size={0.8} /><path className="seed dark" d="M62 62v1M70 70v1M98 44v1M84 28v1" /></Pot></>,
  stew: () => <Pot sauce="m"><Chunk x={64} y={44} /><Chunk x={92} y={40} turn={40} /><Chunk x={82} y={66} turn={-20} /><Coin x={78} y={48} /><Coin x={62} y={62} /><Coin x={99} y={58} /><path className="lentil" d="M72 32h.1M80 28h.1M56 54h.1M90 54h.1M70 74h.1M94 70h.1M84 78h.1M104 48h.1M74 58h.1" /><Leaf x={84} y={36} turn={60} size={0.6} /></Pot>,
  curry: () => <Pot sauce="m"><path className="w" d="M80 16a34 34 0 0 0-22 60C66 66 66 34 80 16Z" /><path className="grain" d="M62 34l3-1M54 46l3 1M58 58l2-2M66 26l2 1M56 66h2" />{[[84, 36], [98, 40], [80, 52], [94, 56], [80, 70], [102, 66]].map(([x, y]) => <Pea key={`${x}${y}`} x={x} y={y} />)}<Leaf x={91} y={47} size={0.8} /><Leaf x={91} y={70} turn={50} size={0.8} /></Pot>,
  chilli: () => <Pot sauce="m"><path className="w" d="M80 16a34 34 0 0 0-22 60C66 66 66 34 80 16Z" /><path className="grain" d="M62 34l3-1M54 46l3 1M58 58l2-2M66 26l2 1M56 66h2" /><Bean x={85} y={36} /><Bean x={100} y={42} turn={50} /><Bean x={81} y={54} turn={-30} /><Bean x={95} y={58} turn={20} /><Bean x={82} y={71} turn={70} /><Strips x={94} y={71} size={0.6} /></Pot>,
  mexicanBowl: () => <Pot sauce="w"><path className="grain" d="M76 46l3-1M84 54l3 1M78 60h3M88 44l2 2M72 52l2 2" /><Put x={62} y={36} turn={-35} size={0.62}><Slices /></Put><path className="s" d="M83 20c12 0 22 7 25 16-4 6-14 8-22 4-5-6-5-14-3-20Z" /><path className="line thin" d="M89 24c5 4 9 8 12 13M86 30c4 3 7 6 9 10" />{[[56, 58], [63, 66], [56, 68], [70, 74], [64, 57], [71, 65]].map(([x, y]) => <Bean key={`${x}${y}`} x={x} y={y} size={0.8} />)}{[[92, 60], [100, 56], [106, 50], [98, 66], [90, 70], [107, 60], [84, 76]].map(([x, y]) => <rect key={`${x}${y}`} className="a" x={x! - 3} y={y! - 3} width="6.5" height="6.5" rx="2" />)}<Tomato x={80} y={50} size={0.7} /></Pot>,
  riceBowl: () => <Bowl><path className="w" d="M43 50C45 28 62 18 80 18s35 10 37 32Z" /><path className="grain" d="M58 40l3-2M66 30l3 1M78 26h3M90 30l3-1M100 40l2 2M84 38h3M72 42l3-1" /><Sticks x={112} y={22} turn={-38} size={0.7} /></Bowl>,
  friedRice: () => <Bowl><path className="w" d="M43 50C45 28 62 18 80 18s35 10 37 32Z" /><path className="grain" d="M58 44l3-2M78 34h3M88 44l3-1M104 44l2 2M70 24l3 1" />{[[56, 38], [70, 34], [88, 26], [100, 36], [78, 44], [66, 46]].map(([x, y]) => <circle key={`${x}${y}`} className="a" cx={x} cy={y} r="3.6" />)}<path className="s" d="M76 24l9 2-2 6-9-1ZM92 40l8 1-1 6-8-1Z" /><rect className="m" x="60" y="26" width="6" height="6" rx="1.5" transform="rotate(20 63 29)" /><Sticks x={114} y={20} turn={-38} size={0.7} /></Bowl>,
  calentado: () => <Plate><Put x={80} y={46} size={1.75}><Mound /></Put><Bean x={58} y={54} /><Bean x={67} y={44} turn={40} /><Bean x={99} y={52} turn={-30} /><Bean x={92} y={42} turn={20} /><Bean x={74} y={60} turn={-20} /><FriedEgg x={80} y={38} size={1.15} /><Leaf x={104} y={68} size={0.8} /><Tomato x={60} y={71} size={0.75} /></Plate>,
  salad: () => <Bowl tone="v"><Leaf x={50} y={38} turn={-50} size={1.7} /><Leaf x={72} y={24} turn={-10} size={1.7} /><Leaf x={96} y={26} turn={30} size={1.7} /><Leaf x={112} y={40} turn={60} size={1.5} /><Round x={66} y={42} /><Tomato x={84} y={36} /><rect className="w" x="94" y="38" width="11" height="11" rx="2" transform="rotate(14 99 43)" /><rect className="w" x="74" y="22" width="9" height="9" rx="2" transform="rotate(-12 78 26)" /><Pea x={80} y={48} /><Pea x={57} y={48} /><Pea x={108} y={48} /></Bowl>,
  wrap: () => <><Put x={62} y={54} turn={-24} size={1.02}><path className="c" d="M-15-26h30v54c0 6-30 6-30 0Z" /><path className="s" d="M-15 2h30v26c0 6-30 6-30 0Z" /><path className="line thin" d="M-15 9h30M-8-14c2 4 2 8 1 12M7-16c1 3 1 7 0 11" /><ellipse className="c" cy="-26" rx="15" ry="9" /><ellipse className="a" cy="-26" rx="11" ry="6" /><circle className="v" cx="-4" cy="-27" r="3.6" /><circle className="w" cx="4" cy="-25" r="3.4" /></Put><Put x={101} y={52} turn={20} size={1.02}><path className="c" d="M-15-26h30v54c0 6-30 6-30 0Z" /><path className="s" d="M-15 2h30v26c0 6-30 6-30 0Z" /><path className="line thin" d="M-15 9h30M-6-15c1 4 1 8 0 11M9-15c1 3 0 7-1 10" /><ellipse className="c" cy="-26" rx="15" ry="9" /><ellipse className="a" cy="-26" rx="11" ry="6" /><circle className="m" cx="-3" cy="-25" r="3.8" /><circle className="v" cx="5" cy="-27" r="3.2" /></Put></>,
  tacos: () => <><Taco x={94} y={36} size={1.05} /><Taco x={68} y={66} size={1.15} /><Lemon x={112} y={76} /></>,
  arepas: (name) => <><Put x={80} y={52}><path className="c" d="M-38 12h76c5 0 5 22-6 22h-64c-11 0-11-22-6-22Z" /><path className={/chicken|beef|pollo/i.test(name) ? 'm' : 's'} d="M-40 6c6-6 12 1 20-3 9-4 15 3 24 0 10-3 16 3 24 0 7-2 12 0 12 4 0 7-6 4-9 9-4 5-8-3-14 0-7 4-11-3-19 0-8 4-13-2-20 0-9 2-19 0-18-10Z" /><path className="a" d="M-30 1c8-7 18-5 24-1 8-5 20-6 32 2Z" /><path className="c" d="M-32-24c18-8 46-8 64 0 9 4 9 24 0 25h-64c-9-1-9-21 0-25Z" /><path className="line thin" d="M-22-18l12 9M-8-21l13 10M8-21l12 10" /></Put>{/egg|huevo/i.test(name) && <FriedEgg x={80} y={24} size={0.95} />}</>,
  avocadoToast: (name) => <Toast><path className="a" d="M58 40c4-10 14-9 22-8 10-2 20 0 22 9 2 10 1 24-4 29-9 4-28 5-36 0-6-6-7-21-4-30Z" />{/egg|huevo/i.test(name) ? <><Egg x={70} y={51} turn={-14} /><Egg x={91} y={53} turn={16} /></> : <Lemon x={80} y={52} />}<path className="seed dark" d="M66 34v1M80 38v1M98 38v1M82 68v1" /></Toast>,
  tomatoToast: (name) => <Toast><Tomato x={66} y={40} size={1.25} /><Tomato x={92} y={42} size={1.25} /><Tomato x={68} y={65} size={1.25} />{/egg|huevo/i.test(name) ? <Egg x={92} y={65} turn={12} /> : <Tomato x={92} y={66} size={1.25} />}<Leaf x={80} y={53} size={0.8} /></Toast>,
  toast: () => <Toast><rect className="s" x="66" y="42" width="28" height="22" rx="5" transform="rotate(-8 80 53)" /></Toast>,
  sandwich: () => <Put x={80} y={52} turn={-12}><path className="m" d="M-46 14h92c4 0 4 15-9 17h-74c-13-2-13-17-9-17Z" /><path className="a" d="M-46 12c8-7 14 2 23-2s15 3 24-1 14 3 23 0 18-1 22 3c-4 8-88 8-92 0Z" /><path className="s" d="M-43 2h86c3 0 3 7 0 7h-86c-3 0-3-7 0-7Z" /><path className="c" d="M-43 2c-5-22 14-31 43-31S48-20 43 2Z" /><path className="line thin" d="M-24-20l9 10M-6-25l9 11M12-24l9 10" /></Put>,
  pancakes: () => <><ellipse className="w" cx="80" cy="82" rx="46" ry="9" /><path className="c" d="M46 70c0-7 68-7 68 0s-2 11-34 11-34-4-34-11Z" /><path className="m" d="M46 58c0-7 68-7 68 0s-2 11-34 11-34-4-34-11Z" /><path className="c" d="M46 46c0-7 68-7 68 0s-2 11-34 11-34-4-34-11Z" /><ellipse className="c" cx="80" cy="42" rx="34" ry="9" /><path className="s" d="M58 41c4-6 40-7 45 0 2 4-1 5-2 10 0 7-6 6-6 0-1-6-7-2-8 3 0 9-7 8-7 1-1-6-6-5-12-6-6 0-12-4-10-8Z" /><Berry x={72} y={33} /><Berry x={84} y={31} /><Berry x={79} y={24} /><Leaf x={91} y={24} size={0.6} /></>,
  smoothie: () => <><path className="line straw" d="M88 40 98 6" /><Cup tone="m"><path className="line pale" d="M68 50l2 24" /><circle className="s" cx="88" cy="58" r="3" /><circle className="s" cx="80" cy="70" r="2.4" /></Cup><Strawberry x={62} y={22} turn={-18} size={0.85} /><Berry x={108} y={82} /><Berry x={118} y={84} /><Leaf x={113} y={74} size={0.6} /></>,
  wok: () => <><path className="d" d="M118 40l26-16c4-2 7 3 3 6l-25 18Z" /><path className="v" d="M30 42h96c-2 28-20 44-48 44S32 70 30 42Z" /><ellipse className="l" cx="78" cy="42" rx="48" ry="14" /><Tree x={56} y={32} size={1.15} /><Tree x={98} y={31} size={1.1} /><Put x={78} y={36} size={0.75}><Slices /></Put><Strips x={77} y={49} size={0.9} /><Coin x={57} y={49} size={0.8} /><Coin x={104} y={47} size={0.8} /><path className="steam" d="M66 16c-4-4 4-7 0-12M80 14c-4-4 4-7 0-12M94 16c-4-4 4-7 0-12" /></>,
  salmon: plateOf(Fillet),
  shrimp: plateOf((at) => <Put {...at}><Shrimp x={-20} y={1} /><Shrimp x={4} y={-4} turn={20} /><Shrimp x={25} y={3} turn={-10} size={0.9} /></Put>),
  chicken: plateOf((at) => <Slices {...at} />),
  roastChicken: plateOf((at) => <Drumstick {...at} />),
  beef: plateOf(Steak),
  fish: plateOf(Fish),
  chickpeas: plateOf((at) => <Put {...at}>{[[-19, 2], [-9, -6], [0, 4], [9, -6], [19, 1], [-10, 8], [10, 9]].map(([x, y]) => <Pea key={`${x}${y}`} x={x} y={y} size={1.35} />)}</Put>),
  dumplings: () => <Plate><Dumpling x={80} y={32} size={0.95} /><Dumpling x={63} y={58} turn={-12} size={0.95} /><Dumpling x={98} y={59} turn={12} size={0.95} /><circle className="v" cx="80" cy="77" r="8" /><path className="line pale" d="M76 76c2-2 6-2 8 0" /></Plate>,
  popcorn: () => <>{[[62, 32], [78, 24], [95, 31], [70, 18], [88, 15], [104, 38], [54, 40], [80, 38]].map(([x, y]) => <Put key={`${x}${y}`} x={x} y={y}><path className="w" d="M-8 2c-4-5 1-10 5-8 2-5 10-4 10 1 5 1 5 8 0 9-2 5-9 5-11 1-2 1-4-1-4-3Z" /><path className="line thin" d="M-1-1c2-1 3 0 3 2" /></Put>)}<path className="w" d="M50 42h60l-8 48H58Z" /><path className="v" d="M50 42h12l4 48h-8ZM74 42h12l-2 48h-8ZM98 42h12l-8 48h-8Z" /></>,
  eggs: () => <Plate><Egg x={64} y={42} turn={-16} size={1.3} /><Egg x={95} y={41} turn={18} size={1.3} /><Egg x={80} y={67} turn={90} size={1.2} /><path className="seed dark" d="M56 62v1M61 66v1M100 64v1M104 60v1M80 48v1M78 32v1" /></Plate>,
  chocolate: (name) => <><Put x={66} y={50} turn={-12}><rect className="v" x="-22" y="-36" width="44" height="68" rx="4" /><path className="line pale" d="M0-36v36M-22-18h44M-22 0h44" /><path className="a" d="M-24 0l8 4 8-4 8 4 8-4 8 4 8-4v30c0 3-1 4-4 4h-40c-3 0-4-1-4-4Z" /></Put>{/orange|naranja/i.test(name) && <Put x={106} y={62}><circle className="m" r="21" /><circle className="c" r="17" /><path className="line thin" d="M0-14v28M-12-7 12 7M-12 7 12-7" /></Put>}</>,
  apple: (name) => <><Apple x={70} y={52} size={1.35} />{/peanut|butter/i.test(name) && <Put x={112} y={66}><rect className="c" x="-14" y="-12" width="28" height="30" rx="5" /><rect className="m" x="-14" y="-2" width="28" height="12" /><rect className="a" x="-15" y="-20" width="30" height="9" rx="3" /></Put>}</>,
  carrots: () => <>{[[56, -14], [70, -4], [84, 6], [98, 16]].map(([x, turn]) => <Put key={x} x={x} y={36} turn={turn}><path className="a" d="M-3-14c-6-8-2-14 0-16 2 4 3 6 3 10 1-4 3-7 7-8 1 6-1 11-4 14Z" /><path className="m" d="M-7-14h14c1 12-2 28-7 38-5-10-8-26-7-38Z" /><path className="line pale" d="M-3-6h4M-1 3h4" /></Put>)}<path className="v" d="M48 62h64c0 18-12 28-32 28S48 80 48 62Z" /><ellipse className="c" cx="80" cy="62" rx="32" ry="8" /><path className="line thin" d="M66 62c6-4 16-3 18 0s-7 4-9 1" /></>,
  strawberries: () => <><Strawberry x={60} y={42} turn={-14} size={1.45} /><Strawberry x={98} y={40} turn={16} size={1.45} /><Strawberry x={80} y={66} size={1.45} /><Nut x={52} y={80} turn={50} /><Nut x={112} y={78} turn={-40} /></>,
  mango: () => <><Put x={70} y={50} turn={-14}><path className="v" d="M-32 6c0-22 18-36 34-32S30-2 26 12 8 34-8 32-32 20-32 6Z" /><path className="s" d="M-25 5c0-16 14-28 28-25s18 18 15 29S3 27-9 25-25 15-25 5Z" /><path className="line thin" d="M-14-16 -10 24M0-21 2 25M12-16 12 20M-24-3 20-6M-23 9l43-2" /></Put><Lemon x={114} y={68} size={1.4} /></>,
  edamame: () => <><Pod x={82} y={26} turn={-10} size={1.35} /><Pod x={72} y={46} turn={12} size={1.35} /><Pod x={94} y={48} turn={-24} size={1.35} /><path className="v" d="M40 56h80c0 20-14 32-40 32S40 76 40 56Z" /><path className="line pale" d="M50 66c3 7 7 11 13 14" /></>,
  potatoes: () => <Plate><Put x={80} y={50} size={1.35}><Chunk x={-17} y={-9} /><Chunk x={2} y={-14} turn={40} /><Chunk x={18} y={-3} turn={-20} /><Chunk x={-14} y={9} turn={20} /><Chunk x={4} y={5} turn={-50} /><Chunk x={13} y={15} /></Put><path className="stick thin-stick" d="M62 72l12-8M96 32l10 6" /></Plate>,
  arepaDiscs: () => <Plate><Disc x={64} y={40} size={1.35} /><Disc x={97} y={43} size={1.35} /><Disc x={80} y={67} size={1.35} /></Plate>,
  broccoli: () => <Plate><Tree x={62} y={38} size={1.5} /><Tree x={98} y={38} size={1.5} /><Tree x={80} y={60} size={1.6} /></Plate>,
  peppers: () => <><Put x={64} y={52}><path className="v" d="M0-22c8-6 24-3 24 14 0 18-8 34-15 34-4 0-5-3-9-3s-5 3-9 3c-7 0-15-16-15-34C-24-25-8-28 0-22Z" /><path className="line pale" d="M-9-14c-2 10-1 22 3 31M9-14c2 10 1 22-3 31" /><path className="a" d="M-6-22c2-6 1-10-2-14l7-3c4 5 5 11 5 17Z" /></Put><Put x={108} y={58} turn={18}><path className="a" d="M-11-26c8-4 20-2 21 8 2 20-2 40-10 42-9 0-15-26-11-50Z" /><path className="line thin" d="M-3-18c-1 12 0 24 3 34" /></Put></>,
  cucumber: () => <><Put x={76} y={36} turn={-16}><rect className="a" x="-44" y="-13" width="70" height="26" rx="13" /><path className="line thin" d="M-32-4h18M-6-4h14M-26 4h12" /><ellipse className="s" cx="26" rx="8" ry="13" /></Put><Round x={66} y={72} size={1.7} /><Round x={94} y={66} size={1.7} /><Round x={114} y={46} size={1.4} /></>,
  avocado: () => <><Put x={66} y={48} turn={-16}><path className="v" d="M0-36c9 0 12 9 16 20 5 9 9 15 9 25a25 25 0 0 1-50 0c0-10 4-16 9-25 4-11 7-20 16-20Z" /><path className="s" d="M0-29c6 0 8 7 11 16 4 8 7 13 7 21a18 18 0 0 1-36 0c0-8 3-13 7-21 3-9 5-16 11-16Z" /><circle className="m" cy="9" r="9.5" /></Put><Put x={110} y={60}><path className="v" d="M-19-6h38c0 17-7 25-19 25s-19-8-19-25Z" /><path className="a" d="M-19-6c3-8 8-7 12-9 6-3 11 0 14 1 6 0 11 3 12 8-8 5-30 5-38 0Z" /></Put></>,
  sauce: () => <Pot sauce="m"><Tomato x={66} y={44} /><Tomato x={92} y={42} turn={40} /><Tomato x={80} y={64} turn={20} /><path className="line pale" d="M72 30c5-3 11-3 16 0M58 58c2 6 6 11 11 13M98 60c-2 5-5 8-9 10" /><Leaf x={98} y={58} size={0.7} /></Pot>,
  pizza: () => <Put x={80} y={52} turn={8}><path className="m" d="M-38-28c22-14 54-14 76 0 4 3 1 10-4 10h-68c-5 0-8-7-4-10Z" /><path className="c" d="M-33-19h66L4 38c-2 4-6 4-8 0Z" /><Tomato x={-9} y={-6} size={0.95} /><Tomato x={11} y={-3} size={0.9} /><Tomato x={0} y={15} size={0.85} /><Leaf x={1} y={-13} size={0.6} /></Put>,
  burger: () => <><path className="c" d="M42 46c0-20 17-30 38-30s38 10 38 30Z" /><path className="seed dark" d="M66 28v1M80 24v1M94 28v1M74 36v1M88 36v1" /><path className="a" d="M38 48c8-5 13 4 21 0s13 4 21 0 13 4 21 0 15-3 21 1c-2 8-82 8-84-1Z" /><rect className="v" x="41" y="55" width="78" height="13" rx="6" /><path className="c" d="M43 70h74c0 12-6 16-14 16H57c-8 0-14-4-14-16Z" /></>,
  cake: () => <><path className="c" d="M40 46 98 24c12 2 20 10 22 22v36H40Z" /><path className="m" d="M40 60h80v9H40Z" /><path className="s" d="M40 46 98 24c12 2 20 10 22 22-4 8-9 8-13 0-4 9-10 9-14 0-4 9-10 9-14 0-4 9-10 9-14 0-4 8-10 8-13 0-4 6-10 6-12 0Z" /><Strawberry x={92} y={22} size={0.8} /></>,
  coffee: () => <><Steam /><path className="line" d="M106 46c14-4 18 18-2 20" /><path className="w" d="M50 36h58c1 28-7 44-22 44H72c-15 0-23-16-22-44Z" /><ellipse className="v" cx="79" cy="37" rx="29" ry="6" /><path className="s" d="M40 84h78c0 5-10 7-39 7s-39-2-39-7Z" /></>,
  croissant: (name) => <><path className="m" d="M34 68c-3-24 18-44 46-44s49 20 46 44c-1 8-12 8-16-1-5-12-17-17-30-17s-25 5-30 17c-4 9-15 9-16 1Z" /><path className="line pale" d="M52 34l10 21M70 26l4 24M92 26l-5 24M109 35 98 55" />{/coffee|café/i.test(name) && <Put x={80} y={74}><path className="w" d="M-13-10h26c0 14-4 21-13 21s-13-7-13-21Z" /><ellipse className="v" cy="-10" rx="13" ry="3.5" /><path className="line" d="M12-6c7-1 8 9-1 10" /></Put>}</>,
  fruit: () => <Bowl><path className="s" d="M50 50C40 34 48 16 60 14c-2 12 2 24 14 34Z" /><Apple x={90} y={36} size={0.95} /><Berry x={64} y={44} size={1.2} /><Berry x={72} y={36} size={1.2} /><Leaf x={112} y={44} turn={30} /></Bowl>,
  cheese: () => <><path className="c" d="M38 62 104 30c12 4 18 14 18 32Z" /><path className="s" d="M38 62h84v20H38Z" /><circle className="m" cx="62" cy="72" r="5" /><circle className="m" cx="94" cy="71" r="6" /><circle className="m" cx="94" cy="48" r="5" /></>,
  /** For a name that says nothing about the food, such as "Dinner with friends". */
  table: () => <Put x={12} y={7.5} size={0.85}><Plate><path className="line rim" d="M62 50a18 18 0 0 1 18-18" /></Plate><Fork x={28} y={48} /><path className="line" d="M132 80V22c8 6 9 22 0 32" /></Put>,
} satisfies Record<string, (name: string) => ReactNode>
export type Dish = keyof typeof DISHES

/** The first line that fits the name wins, so the most telling words come first. English, and some everyday Spanish. */
const WORDS: [RegExp, Dish][] = [
  [/smoothie|milkshake|juice|jugo|batido/i, 'smoothie'], [/croissant/i, 'croissant'], [/wrap|burrito|quesadilla/i, 'wrap'], [/taco|fajita/i, 'tacos'], [/gyoza|dumpling|empanada|ravioli/i, 'dumplings'],
  [/pizza/i, 'pizza'], [/burger|hamburg/i, 'burger'], [/sandwich|baguette|panini|bocadillo/i, 'sandwich'], [/pancake|crêpe|crepe|waffle/i, 'pancakes'],
  [/avocado.*toast|toast.*avocado/i, 'avocadoToast'], [/tomato.*toast|toast.*tomato|bruschetta/i, 'tomatoToast'], [/toast|bread|tostada/i, 'toast'],
  [/^corn arepas$/i, 'arepaDiscs'], [/arepa/i, 'arepas'], [/calentado/i, 'calentado'],
  [/pasta salad/i, 'pastaSalad'], [/gnocchi/i, 'gnocchi'], [/noodle|ramen|pho|pad thai|udon/i, 'noodles'], [/pasta|cacio|spaghetti|carbonara|lasagn|macaroni/i, 'spaghetti'],
  [/fried rice/i, 'friedRice'], [/wok|stir.?fr/i, 'wok'], [/mexican.*bowl|bowl.*mexican|burrito bowl/i, 'mexicanBowl'], [/chilli|chili|frijoles/i, 'chilli'],
  [/soup|sopa|ramen/i, 'soup'], [/stew|slow beef|sancocho|ajiaco|guiso|^lentil/i, 'stew'], [/curry|coconut chickpea|lentils and coconut|dal\b/i, 'curry'],
  [/oats|porridge|granola|muesli|cereal/i, 'oats'], [/chickpea.*salad/i, 'salad'], [/chickpeas/i, 'chickpeas'],
  [/salmon/i, 'salmon'], [/shrimp|prawn|camar/i, 'shrimp'], [/cod\b|fish|tuna|trout|pescado|hake/i, 'fish'], [/chicken.*(tray|roast)|roast.*chicken/i, 'roastChicken'], [/chicken|turkey|pollo/i, 'chicken'], [/beef|steak|carne|pork|lamb/i, 'beef'],
  [/popcorn/i, 'popcorn'], [/chocolate/i, 'chocolate'], [/hummus|carrot/i, 'carrots'], [/strawberr/i, 'strawberries'], [/mango/i, 'mango'], [/edamame/i, 'edamame'], [/apple|manzana/i, 'apple'],
  [/guacamole|avocado|aguacate/i, 'avocado'], [/hogao|sauce|salsa/i, 'sauce'], [/cucumber/i, 'cucumber'], [/broccoli/i, 'broccoli'], [/pepper|courgette|vegetable/i, 'peppers'], [/potato|papas|fries/i, 'potatoes'],
  [/salad|ensalada/i, 'salad'], [/egg|huevo|omelette/i, 'eggs'], [/bowl/i, 'mexicanBowl'], [/rice|arroz|quinoa/i, 'riceBowl'], [/cake|pie\b|torta|brownie|cookie/i, 'cake'], [/cheese|queso/i, 'cheese'],
  [/fruit|fruta|banana|berr|orange|pear|grape/i, 'fruit'], [/coffee|café|tea\b|cocoa/i, 'coffee'],
]
export const dishOf = (name: string): Dish => WORDS.find(([words]) => words.test(name))?.[1] ?? 'table'

/** When the name does not say it, the ingredient that gives the dish its shape does. The most telling ones come first. */
const INGREDIENTS: [RegExp, Dish][] = [
  [/gnocchi/i, 'gnocchi'], [/noodle/i, 'noodles'], [/pasta|spaghetti|lasagn/i, 'spaghetti'], [/corn tortilla/i, 'tacos'], [/tortilla/i, 'wrap'], [/corn flour|masarepa/i, 'arepas'], [/oats/i, 'oats'], [/baguette/i, 'sandwich'],
  [/salmon/i, 'salmon'], [/shrimp|prawn/i, 'shrimp'], [/cod\b|fish|tuna/i, 'fish'], [/chicken|turkey/i, 'chicken'], [/beef|pork|lamb/i, 'beef'], [/lentil/i, 'stew'], [/beans\b/i, 'chilli'], [/chickpea/i, 'curry'],
  [/lettuce|spinach/i, 'salad'], [/\beggs?\b/i, 'eggs'], [/bread/i, 'toast'], [/rice|quinoa/i, 'riceBowl'], [/potato/i, 'potatoes'], [/chocolate/i, 'chocolate'], [/berries|banana|apple|orange|mango/i, 'fruit'],
]
const isDish = (key: string | null): key is Dish => key !== null && Object.hasOwn(DISHES, key)
export const DISH_NAMES = Object.keys(DISHES) as Dish[]
/** "mexicanBowl" is read as "Mexican bowl". */
export const nameOfDish = (dish: Dish) => (dish === 'table' ? 'Empty plate' : dish[0]!.toUpperCase() + dish.slice(1).replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`))

/** The drawing that fits a recipe: by its name, then by what is in it, then by what it is for. */
export function suggestDish({ name, role }: Pick<Recipe, 'name' | 'role'>, ingredients: string[]): Dish {
  const byName = dishOf(name)
  if (byName !== 'table') return byName
  const byIngredient = INGREDIENTS.find(([word]) => ingredients.some((ingredient) => word.test(ingredient)))
  return byIngredient?.[1] ?? (role === 'sauce' ? 'sauce' : role === 'vegetable' ? 'salad' : 'table')
}
export const dishOfRecipe = (recipe: Recipe, foods: FoodsById): Dish =>
  isDish(recipe.drawing) ? recipe.drawing : suggestDish(recipe, recipe.ingredients.map((i) => foods.get(i.foodId)?.name ?? ''))

export type Picture = { name: string; dish: Dish; photoId: string | null }
export const pictureOf = (recipe: Recipe, foods: FoodsById): Picture => ({ name: recipe.name, dish: dishOfRecipe(recipe, foods), photoId: recipe.photoId })
/** One recipe shows its own picture. A plate with several parts shows the image of the main one, or a drawing of the whole plate. */
export function pictureOfMeal(name: string, parts: (Recipe | undefined)[], foods: FoodsById): Picture {
  const main = parts[0]
  if (!main) return { name, dish: dishOf(name), photoId: null }
  return parts.length === 1 || dishOf(name) === 'table' ? { ...pictureOf(main, foods), name } : { name, dish: dishOf(name), photoId: main.photoId }
}

export function Drawing({ name, dish = dishOf(name) }: { name: string; dish?: Dish }) {
  const tint = DISH_NAMES.indexOf(dish) % 2 // the same dish always looks the same
  return <svg className={`dish-cover drawn tint-${tint}`} viewBox="30 0 100 100" aria-hidden="true">{(DISHES[dish] as (name: string) => ReactNode)(name)}</svg>
}
