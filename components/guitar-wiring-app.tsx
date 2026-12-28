'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Zap, Save, Upload, Download, StickyNote, Settings2, RotateCcw, Trash2, Check,
  Plus, X, Battery, Cable, Play, Volume2, SlidersHorizontal,
  ListChecks, ClipboardCheck, Ruler, HelpCircle,
} from 'lucide-react';
import { getGuitarAudio, RIFFS, AMPS } from '@/lib/audio-sim';
import {
  PRESETS, WIRE_COLORS, PICKUP_TYPES,
  defaultLeads, defaultPickupName,
  volumeModule, toneModule, jackModule, batteryModule, pushpullModule, toneppModule,
  switch5Mya, switch3,
  layoutPreset, buildPointMap, orthoPath, computeNets, traceSignal,
  areConnected, circuitRoot, validateWiring,
  type Wire, type PickupInst, type ModuleInst, type PickupType, type ModuleKind,
} from '@/lib/guitar-data';

const LANES = [250, 263, 276, 289, 302, 315, 328, 340, 353, 365];

function lerpHex(hex: string, t: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.round(r + (255 - r) * t); g = Math.round(g + (255 - g) * t); b = Math.round(b + (255 - b) * t);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
// адаптивный кегль заголовка корешка: текст должен занимать ~76% доступной ширины плашки,
// оставляя ~12% запаса слева и справа (кнопка × живёт в правом углу и на текст не влияет)
function fitTitleSize(title: string, availW: number): number {
  const longest = Math.max(...title.split('\n').map((l) => l.length), 1);
  const est = longest * 7.5; // жирный 11px заглавными ≈ 7.5px/символ
  const target = availW * 0.76;
  const size = Math.min(13, Math.max(7, (11 * target) / est));
  return Math.round(size * 10) / 10;
}

// непрозрачная подцветка: тёмный фон, тонированный цветом модуля (провода не просвечивают)
function tintDark(bg: string, fg: string, t: number): string {
  const parse = (h: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(h); return m ? parseInt(m[1], 16) : 0x111827; };
  const b = parse(bg), f = parse(fg);
  const ch = (s: number) => Math.round(((b >> s) & 255) * (1 - t) + ((f >> s) & 255) * t);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
function isGrey(hex: string): boolean {  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return Math.max(r, g, b) - Math.min(r, g, b) <= 24; // near-neutral grey/white
}
// «масса»: нейтральный серый, но НЕ белый (белый в распайке — сигнальный провод)
function isGroundColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const max = Math.max(r, g, b);
  return max - Math.min(r, g, b) <= 24 && max < 232;
}
// «чёрный» провод показываем ТЁМНО-ФИОЛЕТОВЫМ: на тёмной теме чёрный неотличим
// от корпусной штриховки (масса) — а это разные вещи
const BLACK_PURPLE = '#7c3aed';
function isBlackLike(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const max = Math.max(r, g, b);
  return max - Math.min(r, g, b) <= 26 && max <= 110; // очень тёмный нейтральный = «чёрный»
}
function displayColor(c: string, bright = 0): string {
  if (isBlackLike(c)) return BLACK_PURPLE;
  const dark: Record<string, string> = {
    '#6b7280': '#cdd4df',
  };
  let base = dark[c] || c;
  // корпусной серый — в 2 раза темнее, чтобы не путать с сигнальными проводами
  if (isGroundColor(base)) base = darkenHex(base, 0.5);
  if (bright > 0 && isGrey(base)) return lerpHex(base, bright);
  return base;
}

function darkenHex(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}

export type VizStyle = {
  dashOn: boolean; dashLen: number; gapLen: number; width: number;
  stagger: boolean; bright: number; blend: 'normal' | 'screen' | 'lighten';
  highlightOn: boolean; glow: number;
  showKZ: boolean; // показывать значки «возможное КЗ» (по умолчанию выкл. — шумит)
  showVerified: boolean; // показывать галочки «проверено» на проводах
  stripeSameNode: boolean; // провода одного узла (2+ цвета в цепи) рисовать полосатой линией
  mirror: boolean; // true = вид спереди (зеркально); false = вид со стороны пайки (перевёрнутый щиток)
};
const DEFAULT_STYLE: VizStyle = {
  dashOn: true, dashLen: 18, gapLen: 18, width: 4,
  stagger: true, bright: 0, blend: 'screen',
  highlightOn: true, glow: 0.28, showKZ: false, showVerified: true, stripeSameNode: true,
  mirror: false,
};
const STYLE_KEY = 'guitar-wiring-style-v1';

function bezPath(x1: number, y1: number, x2: number, y2: number): string {
  const dy = Math.abs(y2 - y1);
  const c = Math.max(50, dy * 0.45);
  return `M ${x1} ${y1} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`;
}

// ---------- «распорка» проводов у модулей ----------
type V2 = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };

function cubicPoint(p0: V2, c1: V2, c2: V2, p1: V2, t: number): V2 {
  const mt = 1 - t;
  const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, e = t * t * t;
  return { x: a * p0.x + b * c1.x + c * c2.x + e * p1.x, y: a * p0.y + b * c1.y + c * c2.y + e * p1.y };
}

// «Спица»: последние L0 px провода идут в точку строго по прямой с ЗАДАННЫМ направлением —
// несколько проводов в один лепесток расходятся веером от общего направления пучка.
function spokeFan(pts: V2[], end: V2, dir: V2 | undefined, L0: number): V2[] {
  if (!dir) return pts;
  const dist: number[] = new Array(pts.length).fill(0);
  for (let i = pts.length - 2; i >= 0; i--) dist[i] = dist[i + 1] + Math.hypot(pts[i].x - pts[i + 1].x, pts[i].y - pts[i + 1].y);
  const rx = dir.x, ry = dir.y;
  return pts.map((p, i) => {
    const d = dist[i];
    if (d >= L0 + 46) return p;
    const target = { x: end.x + rx * d, y: end.y + ry * d };
    if (d <= L0) return target;
    const k = (L0 + 46 - d) / 46; // плавный переход к спице
    return { x: p.x * (1 - k) + target.x * k, y: p.y * (1 - k) + target.y * k };
  });
}

function distToRect(p: V2, r: Rect): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

function smoothPoints(pts: V2[], passes: number): V2[] {
  let cur = pts;
  for (let k = 0; k < passes; k++) {
    cur = cur.map((p, i) => (i === 0 || i === cur.length - 1 ? p : { x: (cur[i - 1].x + 2 * p.x + cur[i + 1].x) / 4, y: (cur[i - 1].y + 2 * p.y + cur[i + 1].y) / 4 }));
  }
  return cur;
}

function polylineToPath(pts: V2[]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

// Кривая провода с «распоркой»: у точек модуля провода расталкиваются по нормали
// (затухает к границе карточки), а чужие карточки с включённой распоркой провод
// обходит снаружи — заходит только в свои точки.
function spreadCurve(
  a: V2, b: V2,
  opt: {
    fanA: number; fanB: number;      // боковой сдвиг у точек (0 = нет)
    rayA?: V2; rayB?: V2;            // направление «спицы» у точек
    rectA?: Rect; rectB?: Rect;      // карточки своих модулей (для затухания)
    avoid: Rect[];                   // карточки, которые надо обойти снаружи
  },
): string {
  const N = 26;
  const dy = Math.abs(b.y - a.y);
  const c = Math.max(50, dy * 0.45);
  const dxAB = b.x - a.x, dyAB = b.y - a.y;
  const lenAB = Math.hypot(dxAB, dyAB) || 1;
  const ux = -dyAB / lenAB, uy = dxAB / lenAB; // нормаль к хорде A→B

  // карточки, которые надо обойти: берём с запасом, чтобы кривая не задевала рамку
  const avoidPad = opt.avoid.map((r) => ({ x: r.x - 14, y: r.y - 14, w: r.w + 28, h: r.h + 28 }));
  const hitAvoid = (p: V2) => avoidPad.some((r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h);

  const build = (ox: number, oy: number): V2[] => {
    const c1 = { x: a.x + ox, y: a.y + c + oy };
    const c2 = { x: b.x + ox, y: b.y - c + oy };
    const out: V2[] = [];
    for (let i = 0; i <= N; i++) out.push(cubicPoint(a, c1, c2, b, i / N));
    return out;
  };

  // Провод не должен проходить сквозь чужую карточку → подбираем боковой изгиб кривой
  // (контрольные точки сдвигаются по нормали к хорде, концы остаются в точках пайки).
  let basePts: V2[] = build(0, 0);
  if (avoidPad.length > 0) {
    const mags = [0, 70, 120, 180, 250, 330, 430, 560];
    let found = false;
    for (const mag of mags) {
      const dirs = mag === 0 ? [0] : [1, -1];
      for (const sgn of dirs) {
        const cand = build(ux * mag * sgn, uy * mag * sgn);
        if (!cand.some(hitAvoid)) { basePts = cand; found = true; break; }
      }
      if (found) break;
    }
  }

  // «спицы» у точек: направление приходит извне (общий пучок + слот провода)
  let seedPts = basePts;
  if (opt.rayA) seedPts = spokeFan(seedPts, a, opt.rayA, 66);
  if (opt.rayB) seedPts = spokeFan(seedPts, b, opt.rayB, 66);

  const pts: V2[] = seedPts.map((p, i) => {
    let q = { ...p };
    const p0 = basePts[Math.max(0, i - 1)], p1 = basePts[Math.min(N, i + 1)];
    const dx = p1.x - p0.x, dyy = p1.y - p0.y;
    const len = Math.hypot(dx, dyy) || 1;
    const nx = -dyy / len, ny = dx / len;
    // у самой точки сдвига нет (провод выходит из неё), дальше — полная распорка,
    // которая гаснет, как только провод покидает карточку своего модуля
    if (opt.fanA) {
      const grow = Math.min(1, Math.hypot(p.x - a.x, p.y - a.y) / 22);
      const fade = opt.rectA ? 1 - Math.min(1, distToRect(p, opt.rectA) / 150) : 1;
      // внутри «спицы» боковой сдвиг не нужен — он стаскивает провода обратно в пучок
      const spokeW = opt.rayA ? Math.min(1, Math.max(0, 1 - (Math.hypot(p.x - a.x, p.y - a.y) - 56) / 46)) : 0;
      const w = grow * fade * (1 - spokeW);
      q.x += nx * opt.fanA * w; q.y += ny * opt.fanA * w;
    }
    if (opt.fanB) {
      const grow = Math.min(1, Math.hypot(p.x - b.x, p.y - b.y) / 22);
      const fade = opt.rectB ? 1 - Math.min(1, distToRect(p, opt.rectB) / 150) : 1;
      const spokeW = opt.rayB ? Math.min(1, Math.max(0, 1 - (Math.hypot(p.x - b.x, p.y - b.y) - 56) / 46)) : 0;
      const w = grow * fade * (1 - spokeW);
      q.x += nx * opt.fanB * w; q.y += ny * opt.fanB * w;
    }
    return q;
  });

  return polylineToPath(smoothPoints(pts, opt.rayA || opt.rayB ? 1 : 2));
}

// ортогональная дорожка с разведением выходов: у общих точек провода расходятся веером
function fannedOrtho(x1: number, y1: number, x2: number, y2: number, laneY: number, dx1: number, dx2: number): string {
  const k = 10;
  // выступ всегда в сторону дорожки: у выхода — к каналу, у входа — от канала к точке
  const y1k = y1 < laneY ? y1 + k : y1 - k;
  const y2k = y2 > laneY ? y2 - k : y2 + k;
  const p1 = dx1 ? `L ${x1} ${y1k} L ${x1 + dx1} ${y1k} ` : `L ${x1} ${y1k} `;
  const p2 = dx2 ? `L ${x2 + dx2} ${y2k} L ${x2} ${y2k} ` : `L ${x2} ${y2k} `;
  return `M ${x1} ${y1} ${p1}L ${x1 + dx1} ${laneY} L ${x2 + dx2} ${laneY} ${p2}L ${x2} ${y2}`;
}

const STORAGE_KEY = 'guitar-wiring-v6'; // v6: DPDT-пины колонками (левые/правые), сброс старых сохранений со старой геометрией

const ADD_MODULE_OPTIONS: { kind: ModuleKind; label: string }[] = [
  { kind: 'switch5', label: '5-поз переключатель' },
  { kind: 'switch3', label: '3-поз тумблер' },
  { kind: 'volume', label: 'Громкость (потенциометр)' },
  { kind: 'tone', label: 'Тон (потенциометр)' },
  { kind: 'tonepp', label: 'Тон + Push-Pull (одна ручка)' },
  { kind: 'pushpull', label: 'Push-Pull (DPDT отдельно)' },
  { kind: 'battery', label: 'Крона 9V (АКБ)' },
  { kind: 'jack', label: 'Джек (выход)' },
];

function makeModule(kind: ModuleKind): ModuleInst {
  const uid = Math.random().toString(36).slice(2, 7);
  switch (kind) {
    case 'switch5': return switch5Mya('sw_' + uid);
    case 'switch3': return switch3('sw_' + uid);
    case 'volume': return volumeModule('vol_' + uid, 'ГРОМКОСТЬ');
    case 'tone': return toneModule('tone_' + uid, 'ТОН');
    case 'tonepp': return toneppModule('tone_' + uid, 'ТОН + PUSH-PULL');
    case 'pushpull': return pushpullModule('pp_' + uid);
    case 'battery': return batteryModule('batt_' + uid);
    case 'jack': return jackModule('jack_' + uid);
    default: return { id: 'gen_' + uid, kind: 'generic', title: 'МОДУЛЬ', accent: '#64748b', lugs: [{ key: 'a', label: 'A', color: '#9ca3af' }, { key: 'b', label: 'B', color: '#9ca3af' }] };
  }
}

export default function GuitarWiringApp() {
  const [presetId, setPresetId] = useState('custom');
  const [pickups, setPickups] = useState<PickupInst[]>(() => PRESETS[0].pickups);
  const [modules, setModules] = useState<ModuleInst[]>(() => PRESETS[0].modules);
  const [wires, setWires] = useState<Wire[]>(() => PRESETS[0].wires);
  const [notes, setNotes] = useState(PRESETS[0].notes);

  const [switchPos, setSwitchPos] = useState(1);
  const [pullUp, setPullUp] = useState(false);
  const [mode, setMode] = useState<'edit' | 'sim'>('edit');
  const [selPoint, setSelPoint] = useState<string | null>(null);
  const [selWire, setSelWire] = useState<string | null>(null);
  const [wireColor, setWireColor] = useState('#ef4444');
  const [showEquip, setShowEquip] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showAddMod, setShowAddMod] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number; title: string; desc?: string } | null>(null);
  const [knob, setKnob] = useState<Record<string, number>>({});
  const [soundOn, setSoundOn] = useState(false);
  const [riffId, setRiffId] = useState('metal');
  const [ampId, setAmpId] = useState('overdrive');
  const [speed, setSpeed] = useState(0.75); // 0.5 / 0.75 / 1.0 × tempo
  const [view, setView] = useState<'static' | 'free'>('free'); // free — по умолчанию
  const [freePos, setFreePos] = useState<Record<string, { x: number; y: number }>>({});
  const [vstyle, setVstyle] = useState<VizStyle>(DEFAULT_STYLE);
  const [showStyle, setShowStyle] = useState(false);
  const [panel, setPanel] = useState<'none' | 'solder' | 'check' | 'probe'>('none'); // Чек-лист пайки / Проверка схемы / Мультиметр
  const [probeSel, setProbeSel] = useState<{ a: string | null; b: string | null }>({ a: null, b: null });
  const [showHelp, setShowHelp] = useState(false);
  const [wireParity, setWireParity] = useState<Record<string, number>>({}); // 0/1 — в какой половине периода рисует провод
  const [zoom, setZoom] = useState(100); // масштаб полотна, % (100 = вписать в видимую область)
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const [wrapSize, setWrapSize] = useState<{ w: number; h: number } | null>(null);
  const dragRef = useRef<null | { type: 'lever' | 'knob' | 'move'; id?: string; startY: number; startVal: number; startX?: number; baseX?: number; baseY?: number }>(null);

  const getKnob = (id: string) => (knob[id] ?? 10);

  const layout = useMemo(() => layoutPreset(pickups, modules, vstyle.mirror), [pickups, modules, vstyle.mirror]);
  const effLayout = useMemo(() => {
    if (view !== 'free') return layout;
    const off = (id: string) => freePos[id] || { x: 0, y: 0 };
    const points = layout.points.map((p) => { const o = off(p.moduleId); return { ...p, x: p.x + o.x, y: p.y + o.y }; });
    const puLayout = layout.puLayout.map((pl) => { const o = off(pl.pickup.id); return { ...pl, cx: pl.cx + o.x, oy: o.y }; });
    const modLayout = layout.modLayout.map((ml) => { const o = off(ml.module.id); return { ...ml, cardX: ml.cardX + o.x, oy: o.y }; });
    return { ...layout, points, puLayout, modLayout };
  }, [layout, view, freePos]);
  const pointMap = useMemo(() => buildPointMap(effLayout.points), [effLayout]);

  const switchModule = useMemo(() => modules.find((m) => m.kind === 'switch5' || m.kind === 'switch3'), [modules]);
  const positions = switchModule?.positions ?? 5;

  // load from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.presetId) setPresetId(d.presetId);
        if (d.pickups) setPickups(d.pickups);
        if (d.modules) setModules(d.modules);
        if (d.wires) setWires(d.wires);
        if (typeof d.notes === 'string') setNotes(d.notes);
        if (d.switchPos) setSwitchPos(d.switchPos);
        if (typeof d.pullUp === 'boolean') setPullUp(d.pullUp);
        if (d.knob) setKnob(d.knob);
        // free — режим по умолчанию: разово переключаем старые сохранения со static,
        // дальше выбор пользователя сохраняется как есть
        const freeMigrated = localStorage.getItem('gw-viewfree-migrated') === '1';
        if (!freeMigrated) {
          setView('free');
          localStorage.setItem('gw-viewfree-migrated', '1');
        } else if (d.view === 'static' || d.view === 'free') {
          setView(d.view);
        }
        if (d.freePos && typeof d.freePos === 'object') setFreePos(d.freePos);
      } else {
        setShowTip(true);
      }
    } catch { /* ignore */ }
    try {
      const rs = localStorage.getItem(STYLE_KEY);
      if (rs) setVstyle({ ...DEFAULT_STYLE, ...JSON.parse(rs) });
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);

  // save visual-style settings (independent of preset)
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(STYLE_KEY, JSON.stringify(vstyle)); } catch { /* ignore */ }
  }, [vstyle, loaded]);

  // save
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ presetId, pickups, modules, wires, notes, switchPos, pullUp, knob, view, freePos }));
    } catch { /* ignore */ }
  }, [presetId, pickups, modules, wires, notes, switchPos, pullUp, knob, view, freePos, loaded]);

  // ---------- UNDO / REDO ----------
  // Снимок документа (всё, что сохраняется в localStorage) как строка.
  const docJson = useMemo(
    () => JSON.stringify({ presetId, pickups, modules, wires, notes, switchPos, pullUp, knob, view, freePos }),
    [presetId, pickups, modules, wires, notes, switchPos, pullUp, knob, view, freePos],
  );
  const undoStack = useRef<string[]>([]);
  const redoStack = useRef<string[]>([]);
  const curSnap = useRef<string>('');
  const lastPushAt = useRef(0);

  // История пишется сразу (чтобы Ctrl+Z работал мгновенно), но серия быстрых правок
  // склеивается в один шаг: перетаскивание модуля = одна отмена, а не сто.
  useEffect(() => {
    if (!loaded || !docJson) return;
    if (!curSnap.current) { curSnap.current = docJson; return; } // базовая точка после загрузки
    if (docJson === curSnap.current) return;
    const prev = curSnap.current;
    const now = Date.now();
    if (prev && now - lastPushAt.current >= 300) {
      undoStack.current.push(prev);
      if (undoStack.current.length > 80) undoStack.current.shift();
      redoStack.current = [];
      lastPushAt.current = now;
    }
    curSnap.current = docJson;
  }, [docJson, loaded]);

  // Ctrl+Z — отменить, Ctrl+Shift+Z / Ctrl+Y — вернуть.
  useEffect(() => {
    const applySnap = (json: string) => {
      try {
        const s = JSON.parse(json);
        curSnap.current = json;
        if (s.presetId) setPresetId(s.presetId);
        setPickups(s.pickups); setModules(s.modules); setWires(s.wires);
        setNotes(s.notes); setSwitchPos(s.switchPos); setPullUp(s.pullUp);
        setKnob(s.knob); setView(s.view); setFreePos(s.freePos);
        setSelWire(null); setSelPoint(null);
      } catch { /* ignore */ }
    };
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const tgt = e.target as HTMLElement | null;
      // в текстовых полях не мешаем нативной отмене ввода
      if (tgt && tgt.closest && tgt.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      const isUndo = k === 'z' && !e.shiftKey;
      const isRedo = (k === 'z' && e.shiftKey) || k === 'y';
      if (!isUndo && !isRedo) return;
      const from = isUndo ? undoStack.current : redoStack.current;
      if (from.length === 0) return;
      e.preventDefault();
      const json = from.pop()!;
      (isUndo ? redoStack : undoStack).current.push(curSnap.current);
      applySnap(json);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // clamp switch position when positions changes
  useEffect(() => {
    if (switchPos > positions) setSwitchPos(positions);
  }, [positions, switchPos]);

  function loadPreset(id: string) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id);
    setPickups(JSON.parse(JSON.stringify(p.pickups)));
    setModules(JSON.parse(JSON.stringify(p.modules)));
    setWires(JSON.parse(JSON.stringify(p.wires)));
    setNotes(p.notes);
    setSwitchPos(1);
    setPullUp(false);
    setKnob({});
    setSelPoint(null);
    setSelWire(null);
  }

  function pruneWires(validIds: Set<string>) {
    setWires((ws) => ws.filter((w) => validIds.has(w.from) && validIds.has(w.to)));
  }

  function setPickupType(pickupId: string, type: PickupType) {
    setPickups((ps) => {
      const next = ps.map((p) =>
        p.id === pickupId ? { ...p, type, name: defaultPickupName(type), leads: defaultLeads(type) } : p,
      );
      const lay = layoutPreset(next, modules);
      const ids = new Set(lay.points.map((pt) => pt.id));
      setWires((ws) => ws.filter((w) => ids.has(w.from) && ids.has(w.to)));
      return next;
    });
  }

  function addPickup() {
    setPickups((ps) => [...ps, { id: 'pu_' + Math.random().toString(36).slice(2, 7), type: 'single', name: 'Новый датчик', leads: defaultLeads('single') }]);
  }
  function deletePickup(id: string) {
    const next = pickups.filter((p) => p.id !== id);
    setPickups(next);
    const lay = layoutPreset(next, modules);
    const ids = new Set(lay.points.map((pt) => pt.id));
    pruneWires(ids);
  }

  function addModule(kind: ModuleKind) {
    const m = makeModule(kind);
    setModules((ms) => [...ms, m]);
    setShowAddMod(false);
  }
  function deleteModule(id: string) {
    const next = modules.filter((m) => m.id !== id);
    setModules(next);
    const lay = layoutPreset(pickups, next);
    const ids = new Set(lay.points.map((pt) => pt.id));
    pruneWires(ids);
  }

  function handlePointClick(id: string) {
    if (panel === 'probe') {
      // режим мультиметра: собираем пару точек
      setProbeSel((s) => (!s.a ? { a: id, b: null } : s.b ? { a: id, b: null } : s.a === id ? { a: null, b: null } : { a: s.a, b: id }));
      return;
    }
    if (mode !== 'edit') return;
    if (!selPoint) {
      setSelPoint(id);
      setSelWire(null);
    } else if (selPoint === id) {
      setSelPoint(null);
    } else {
      const nw: Wire = { id: 'w_' + Math.random().toString(36).slice(2, 8), from: selPoint, to: id, color: wireColor };
      setWires((ws) => [...ws, nw]);
      setSelPoint(null);
    }
  }

  function handleWireClick(id: string) {
    if (mode !== 'edit') return;
    setSelWire(id);
    setSelPoint(null);
    const w = wires.find((x) => x.id === id);
    if (w) setWireColor(w.color);
  }

  function updateWire(id: string, patch: Partial<Wire>) {
    setWires((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }
  function updateModule(id: string, patch: Partial<ModuleInst>) {
    setModules((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  function deleteWire(id: string) {
    setWires((ws) => ws.filter((w) => w.id !== id));
    setSelWire(null);
  }
  function resetWires() {
    const p = PRESETS.find((x) => x.id === presetId) ?? PRESETS[0];
    setWires(JSON.parse(JSON.stringify(p.wires)));
    setSelWire(null); setSelPoint(null);
  }
  function clearWires() {
    setWires([]); setSelWire(null); setSelPoint(null);
  }
  function deletePointWires(pid: string) {
    setWires((ws) => ws.filter((w) => w.from !== pid && w.to !== pid));
    setSelPoint(null);
  }

  function exportJSON() {
    const data = { presetId, pickups, modules, wires, notes, switchPos, pullUp };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'guitar-wiring.json';
    a.click();
  }
  function importJSON(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result as string);
        if (d.pickups) setPickups(d.pickups);
        if (d.modules) setModules(d.modules);
        if (d.wires) setWires(d.wires);
        if (typeof d.notes === 'string') setNotes(d.notes);
        if (d.presetId) setPresetId(d.presetId);
        if (d.switchPos) setSwitchPos(d.switchPos);
        if (typeof d.pullUp === 'boolean') setPullUp(d.pullUp);
      } catch { alert('Неверный файл'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function exportPNG() {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    const svg64 = btoa(unescape(encodeURIComponent(xml)));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = layout.width * 2;
      canvas.height = (view === 'free' ? 900 : 678) * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#0c1222';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'guitar-wiring.png';
      a.click();
    };
    img.src = 'data:image/svg+xml;base64,' + svg64;
  }

  // размер видимой области канваса (для динамического вписывания)
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const measure = () => setWrapSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sim = useMemo(() => traceSignal(wires, switchPos, pullUp, modules, pickups), [wires, switchPos, pullUp, modules, pickups]);

  // Раскраска проводов в две «половины периода»: провода, идущие рядом, никогда не рисуют
  // штрих одновременно (один штрихует — другой пропускает). Считается по реальным путям.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const els = [...svg.querySelectorAll('path[data-wire-id]')] as SVGPathElement[];
    if (els.length === 0) return;
    const N = 40;
    const samples = els.map((el) => {
      try {
        const L = el.getTotalLength();
        const pts: { x: number; y: number }[] = [];
        for (let k = 0; k <= N; k++) { const p = el.getPointAtLength((L * k) / N); pts.push({ x: p.x, y: p.y }); }
        return { id: el.dataset.wireId!, pts };
      } catch { return { id: el.dataset.wireId!, pts: [] as { x: number; y: number }[] }; }
    });
    if (!vstyle.stagger || !vstyle.dashOn) return;
    // граф близости: доля точек провода A, рядом с которыми (< 5) проходит B
    const adj: Record<string, string[]> = {};
    for (const s of samples) adj[s.id] = [];
    for (let a = 0; a < samples.length; a++) {
      for (let b = a + 1; b < samples.length; b++) {
        const A = samples[a].pts, B = samples[b].pts;
        if (!A.length || !B.length) continue;
        let near = 0;
        for (const pa of A) {
          if (B.some((pb) => Math.abs(pa.x - pb.x) < 5 && Math.abs(pa.y - pb.y) < 5)) near++;
        }
        if (near / A.length > 0.12) { adj[samples[a].id].push(samples[b].id); adj[samples[b].id].push(samples[a].id); }
      }
    }
    // жадная 2-раскраска
    const color: Record<string, number> = {};
    for (const s of samples) {
      if (color[s.id] !== undefined) continue;
      color[s.id] = 0;
      const queue = [s.id];
      while (queue.length) {
        const cur = queue.shift()!;
        for (const nb of adj[cur]) {
          if (color[nb] === undefined) { color[nb] = 1 - color[cur]; queue.push(nb); }
        }
      }
    }
    setWireParity((prev) => (JSON.stringify(prev) === JSON.stringify(color) ? prev : color));
  }, [wires, freePos, view, vstyle.stagger, vstyle.dashOn, vstyle.mirror, vstyle.width]);
  const netColors = useMemo(() => computeNets(wires, switchPos, pullUp, modules), [wires, switchPos, pullUp, modules]);

  // границы содержимого канваса: датчики сверху, корешки модулей снизу (с учётом ручной раскладки)
  const contentBounds = useMemo(() => {
    const puOys = pickups.map((p) => freePos[p.id]?.y ?? 0);
    const modOys = modules.map((m) => freePos[m.id]?.y ?? 0);
    const top = Math.min(12, 30 + (puOys.length ? Math.min(...puOys) : 0) - 20);
    const bottom = Math.max(378 + (modOys.length ? Math.max(...modOys) : 0) + 268, view === 'static' ? 686 : 660);
    return { top, bottom };
  }, [pickups, modules, freePos, view]);

  // viewBox = вся видимая область: содержимое вписано по масштабу, пустые края остаются рабочим полотном
  const vb = useMemo(() => {
    if (!wrapSize || wrapSize.w < 50 || wrapSize.h < 50) return { x: 0, y: 0, w: layout.width, h: view === 'free' ? 900 : 678 };
    const contentH = contentBounds.bottom - contentBounds.top;
    const fit = Math.min(wrapSize.w / layout.width, wrapSize.h / contentH) * (zoom / 100);
    const w = wrapSize.w / fit, h = wrapSize.h / fit;
    return {
      x: layout.width / 2 - w / 2,
      y: (contentBounds.top + contentBounds.bottom) / 2 - h / 2,
      w, h,
    };
  }, [wrapSize, contentBounds, zoom, view, layout.width]);

  // валидатор «работает ли схема до пайки»
  const checks = useMemo(() => validateWiring(wires, switchPos, pullUp, modules, pickups), [wires, switchPos, pullUp, modules, pickups]);

  // мультиметр: соединены ли выбранные точки + состав их цепей (для подсветки)
  const probeRes = useMemo(
    () => (probeSel.a && probeSel.b ? areConnected(wires, switchPos, pullUp, modules, probeSel.a, probeSel.b) : null),
    [probeSel, wires, switchPos, pullUp, modules],
  );
  const probeNetIds = useMemo(() => {
    const s = new Set<string>();
    if (panel !== 'probe' || !probeSel.a) return s;
    const rootA = circuitRoot(wires, switchPos, pullUp, modules, probeSel.a);
    const rootB = probeSel.b ? circuitRoot(wires, switchPos, pullUp, modules, probeSel.b) : null;
    for (const w of wires) {
      if (w.disabled) continue;
      const r = circuitRoot(wires, switchPos, pullUp, modules, w.from);
      if (r === rootA || (rootB && r === rootB)) { s.add(w.from); s.add(w.to); }
    }
    s.add(probeSel.a);
    if (probeSel.b) s.add(probeSel.b);
    return s;
  }, [panel, probeSel, wires, switchPos, pullUp, modules]);

  // ---- audio voicing from active pickups ----
  const voicing = useMemo(() => {
    const act = sim.active;
    if (!act.length) return { peak: 2600, gainDb: 0, bright: 0.3, level: 0, drive: 3 };
    let peakSum = 0, brightSum = 0, levelSum = 0, driveSum = 0;
    for (const id of act) {
      const idx = pickups.findIndex((p) => p.id === id);
      const p = pickups.find((p) => p.id === id);
      if (!p) continue;
      const posFrac = pickups.length > 1 ? idx / (pickups.length - 1) : 0.5; // 0 нек .. 1 бридж
      const fat = p.type === 'humbucker' || p.type === 'hum2' || p.type === 'active' || p.type === 'rail';
      // single-coils: bright, lower output, almost clean; humbuckers: fatter/darker, hot, more breakup
      let peak = fat ? (1500 + posFrac * 1500) : (2600 + posFrac * 2400);
      let bright = fat ? (0.25 + posFrac * 0.35) : (0.6 + posFrac * 0.4);
      let level = fat ? (p.type === 'rail' ? 0.85 : 1.0) : 0.55;
      let drive = fat ? (p.type === 'active' ? 8 : 10) : 2.5;
      if (p.type === 'rail') drive = 6;
      // coil-split a humbucker/rail -> thinner, brighter, quieter, cleaner (sounds single-ish)
      if (pullUp && (p.type === 'humbucker' || p.type === 'rail')) {
        peak += 1100; bright += 0.25; level *= 0.68; drive *= 0.45;
      }
      peakSum += peak; brightSum += bright; levelSum += level; driveSum += drive;
    }
    const n = act.length;
    return {
      peak: peakSum / n,
      gainDb: n > 1 ? 5 : 4,
      bright: Math.min(1, brightSum / n),
      level: Math.min(1, levelSum / n),
      drive: driveSum / n,
    };
  }, [sim.active, pickups, pullUp]);

  const volMod = useMemo(() => modules.find((m) => m.kind === 'volume'), [modules]);
  const toneMod = useMemo(() => modules.find((m) => m.kind === 'tone' || m.kind === 'tonepp'), [modules]);
  const volVal = volMod ? getKnob(volMod.id) : 10;
  const toneVal = toneMod ? getKnob(toneMod.id) : 10;
  const muted = sim.active.length === 0;
  const showSignal = true; // всегда подсвечивать активные датчики/провода по текущей позиции переключателя (в т.ч. в режиме «Правка»)

  // push updated params to the audio engine live (so changing pickup / tone / volume
  // is heard immediately while a riff loops)
  useEffect(() => {
    if (!soundOn) return;
    const a = getGuitarAudio();
    a.setAmp(AMPS.find((x) => x.id === ampId) ?? AMPS[0]);
    a.setVoicing({ peak: voicing.peak, gainDb: voicing.gainDb, bright: voicing.bright, level: voicing.level || 1, drive: voicing.drive });
    a.setControls(toneVal, volVal, muted, voicing.level || 1);
  }, [soundOn, ampId, voicing, toneVal, volVal, muted]);

  async function playSound() {
    const a = getGuitarAudio();
    await a.resume();
    a.setAmp(AMPS.find((x) => x.id === ampId) ?? AMPS[0]);
    a.setVoicing({ peak: voicing.peak, gainDb: voicing.gainDb, bright: voicing.bright, level: voicing.level || 1, drive: voicing.drive });
    a.setControls(toneVal, volVal, muted, voicing.level || 1);
    setSoundOn(true); // the effect below (re)starts the loop and restarts it on riff/speed change
  }

  // (re)start the looping riff whenever playback is on and the chosen riff or speed changes
  useEffect(() => {
    if (!soundOn) return;
    const a = getGuitarAudio();
    const riff = RIFFS.find((r) => r.id === riffId) ?? RIFFS[0];
    a.playRiff(riff, Math.round(riff.bpm * speed), true);
  }, [soundOn, riffId, speed]);

  function stopSound() {
    const a = getGuitarAudio();
    a.stopRiff();
    a.setControls(toneVal, volVal, true, 0);
    setSoundOn(false);
  }

  // пересчёт клиентских координат в координаты полотна (учитывает динамический viewBox)
  function clientToSvg(clientX: number, clientY: number): { x: number; y: number } {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    const v = svg.viewBox.baseVal;
    return {
      x: v.x + (clientX - r.left) * (v.width / r.width),
      y: v.y + (clientY - r.top) * (v.height / r.height),
    };
  }

  // ---- pointer drag for lever & knobs ----
  useEffect(() => {
    function move(e: PointerEvent) {
      const d = dragRef.current;
      if (!d || !svgRef.current) return;
      if (d.type === 'lever') {
        const sw = effLayout.modLayout.find((x) => x.module.kind === 'switch5' || x.module.kind === 'switch3');
        if (!sw) return;
        const svgX = clientToSvg(e.clientX, e.clientY).x;
        const trackX = sw.cardX + 20, trackW = sw.cardW - 40;
        let pos = Math.round(((svgX - trackX) / trackW) * (positions - 1)) + 1;
        pos = Math.max(1, Math.min(positions, pos));
        setSwitchPos(pos);
      } else if (d.type === 'knob' && d.id) {
        const dy = e.clientY - d.startY;
        let v = d.startVal - dy / 12;
        v = Math.max(0, Math.min(10, v));
        const id = d.id;
        setKnob((k) => ({ ...k, [id]: Math.round(v * 10) / 10 }));
      } else if (d.type === 'move' && d.id) {
        const r = svgRef.current.getBoundingClientRect();
        const v = svgRef.current.viewBox.baseVal;
        const sc = v.width / r.width;
        const nx = (d.baseX ?? 0) + (e.clientX - (d.startX ?? 0)) * sc;
        const ny = (d.baseY ?? 0) + (e.clientY - d.startY) * sc;
        const id = d.id;
        setFreePos((fp) => ({ ...fp, [id]: { x: nx, y: ny } }));
      }
    }
    function up() { dragRef.current = null; }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [effLayout, positions]);

  // greedy lane assignment for wires
  const laneMap = useMemo(() => {
    const map: Record<string, number> = {};
    const laneEnds: number[] = LANES.map(() => -Infinity);
    const sorted = [...wires].filter((w) => !w.disabled).sort((a, b) => {
      const ax = Math.min(pointMap[a.from]?.x ?? 0, pointMap[a.to]?.x ?? 0);
      const bx = Math.min(pointMap[b.from]?.x ?? 0, pointMap[b.to]?.x ?? 0);
      return ax - bx;
    });
    for (const w of sorted) {
      const pf = pointMap[w.from]; const pt = pointMap[w.to];
      if (!pf || !pt) continue;
      const x1 = Math.min(pf.x, pt.x); const x2 = Math.max(pf.x, pt.x);
      let placed = false;
      for (let i = 0; i < LANES.length; i++) {
        if (laneEnds[i] < x1) { map[w.id] = LANES[i]; laneEnds[i] = x2; placed = true; break; }
      }
      if (!placed) map[w.id] = LANES[LANES.length - 1];
    }
    return map;
  }, [wires, pointMap]);

  // порядок проводов (сортировка по X середины пути) — для чередования сегментов:
  // чёт/нечет определяет, какой провод рисует в первой половине периода, какой — во второй
  const wireOrder = useMemo(() => {
    const map: Record<string, number> = {};
    const active = wires.filter((w) => !w.disabled);
    [...active].sort((a, b) => {
      const pa = pointMap[a.from], qa = pointMap[a.to], pb = pointMap[b.from], qb = pointMap[b.to];
      if (!pa || !qa || !pb || !qb) return 0;
      return (pa.x + qa.x) - (pb.x + qb.x);
    }).forEach((w, i) => { map[w.id] = i; });
    return map;
  }, [wires, pointMap]);

  // «Коротят» = провода, которые в ОДНОЙ цепи (по постоянным проводам, без позиций переключателя)
  // собрали 2+ РАЗНЫХ цвета: красный+белый одного звучка, сигнал+масса и т.п.
  // Такие провода — один и тот же узел, поэтому каждый рисуется полосатой линией,
  // где сегменты по кругу чередуются ВСЕМИ цветами цепи (красный-белый-красный-белый…).
  // Все нейтральные серые (масса) считаются одним цветом, поэтому обычная земля не «коротит».
  const shortInfo = useMemo(() => {
    const parent: Record<string, string> = {};
    const find = (a: string): string => {
      if (parent[a] === undefined) parent[a] = a;
      let x = a;
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
    for (const w of wires) { if (!w.disabled) union(w.from, w.to); }
    const groupColors: Record<string, Set<string>> = {};
    for (const w of wires) {
      if (w.disabled) continue;
      const r = find(w.from);
      (groupColors[r] ||= new Set<string>()).add(w.color);
    }
    const classesByRoot: Record<string, string[]> = {};
    for (const [root, set] of Object.entries(groupColors)) {
      const classes: string[] = [];
      for (const c of set) {
        const cl = isGroundColor(c) ? '#cdd5e0' : c; // любой серый = «масса»
        if (!classes.includes(cl)) classes.push(cl);
      }
      classesByRoot[root] = classes;
    }
    const res: Record<string, string[]> = {};
    for (const w of wires) {
      if (w.disabled) continue;
      const classes = classesByRoot[find(w.from)] || [];
      if (classes.length >= 2) res[w.id] = classes; // 2+ цвета в цепи → провода коротят
    }
    return res;
  }, [wires]);

  // Провода, электрически связанные с КОРПУСОМ/массой (по постоянным проводам).
  // На них сверху кладём одну общую «корпусную» штриховку — 50% чёрные диагонали:
  // цвет провода остаётся виден, но все корпусные провода читаются одинаково.
  const groundWires = useMemo(() => {
    const parent: Record<string, string> = {};
    const find = (a: string): string => {
      if (parent[a] === undefined) parent[a] = a;
      let x = a;
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
    for (const w of wires) { if (!w.disabled) union(w.from, w.to); }
    const groundRoots = new Set<string>();
    for (const p of Object.values(pointMap)) {
      if (p.ground) groundRoots.add(find(p.id));
    }
    const res: Record<string, boolean> = {};
    for (const w of wires) {
      if (!w.disabled && groundRoots.has(find(w.from))) res[w.id] = true;
    }
    return res;
  }, [wires, pointMap]);

  // угол провода: корпусную штриховку поворачиваем вместе с проводом, чтобы у всех
  // корпусных проводов рисунок был ОДИН и тот же (не зависел от направления на экране)
  function wireAngle(w: Wire): number {
    const a = pointMap[w.from], b = pointMap[w.to];
    if (!a || !b) return 0;
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  }

  // разведение вертикалей у общих точек (например, 6 проводов на корпус громкости):
  // каждый провод получает свой небольшой сдвиг по X на выходе, чтобы не наслаивались
  const exits = useMemo(() => {
    const per: Record<string, number> = {};
    const out: Record<string, number> = {};
    const seen: Record<string, number> = {};
    for (const w of wires) {
      if (w.disabled) continue;
      for (const e of [w.from, w.to]) per[e] = (per[e] || 0) + 1;
    }
    for (const w of wires) {
      if (w.disabled) continue;
      for (const e of [w.from, w.to]) {
        const i = seen[e] ?? 0;
        seen[e] = i + 1;
        const n = per[e];
        out[`${w.id}|${e}`] = n > 1 ? (i - (n - 1) / 2) * 6 : 0;
      }
    }
    return out;
  }, [wires]);

  // «Распорка»: карточки модулей с включённой распоркой + слоты проводов на общих точках.
  // Слот даёт проводам, идущим в одну точку, разойтись «как одноимённые полюса».
  const spreadInfo = useMemo(() => {
    const spreadIds = new Set(modules.filter((m) => m.spread).map((m) => m.id));
    if (spreadIds.size === 0) return null;
    const rects = effLayout.modLayout.map((ml) => {
      const oy = view === 'free' ? ((ml as { oy?: number }).oy ?? 0) : 0;
      return { id: ml.module.id, x: ml.cardX, y: 392 + oy, w: ml.cardW, h: 216 };
    });
    const per: Record<string, number> = {};
    for (const w of wires) {
      if (w.disabled) continue;
      per[w.from] = (per[w.from] || 0) + 1;
      per[w.to] = (per[w.to] || 0) + 1;
    }
    const seen: Record<string, number> = {};
    const fan: Record<string, number> = {};
    const ray: Record<string, V2> = {};
    // общее направление пучка у каждой точки (среднее по проводам, идущим в неё)
    const bundle: Record<string, { x: number; y: number }> = {};
    for (const w of wires) {
      if (w.disabled) continue;
      for (const [e, other] of [[w.from, w.to], [w.to, w.from]] as [string, string][]) {
        const p = pointMap[e], q = pointMap[other];
        if (!p || !q || per[e] < 2 || !spreadIds.has(p.moduleId)) continue;
        const dx = q.x - p.x, dy = q.y - p.y;
        const l = Math.hypot(dx, dy) || 1;
        const acc = (bundle[e] ||= { x: 0, y: 0 });
        acc.x += dx / l; acc.y += dy / l;
      }
    }
    for (const w of wires) {
      if (w.disabled) continue;
      for (const e of [w.from, w.to]) {
        const i = seen[e] ?? 0; seen[e] = i + 1;
        const n = per[e];
        const pt = pointMap[e];
        const acc = bundle[e];
        if (n > 1 && pt && acc && spreadIds.has(pt.moduleId)) {
          const stepPx = Math.min(20, 150 / (n - 1));            // боковой сдвиг, px
          const stepDeg = Math.min(110, 24 * n) / (n - 1);        // шаг «спиц», градусы
          fan[`${w.id}|${e}`] = (i - (n - 1) / 2) * stepPx;
          // ОБСОЛЮТНЫЙ угол: направление пучка + слот → веер без наложений
          const base = Math.atan2(acc.y, acc.x);
          const a = base + ((i - (n - 1) / 2) * stepDeg * Math.PI) / 180;
          ray[`${w.id}|${e}`] = { x: Math.cos(a), y: Math.sin(a) };
        }
      }
    }
    return { rects, fan, ray, spreadIds };
  }, [modules, wires, effLayout, view, pointMap]);

  // «Акцент»: включённые модули и все провода, идущие в них, — в полной видимости,
  // остальные модули и их провода — на 50% прозрачнее.
  const focusIds = useMemo(() => new Set(modules.filter((m) => m.focus).map((m) => m.id)), [modules]);
  const focusOn = focusIds.size > 0;
  function isWireFocused(w: Wire): boolean {
    if (!focusOn) return true;
    const a = pointMap[w.from]?.moduleId; const b = pointMap[w.to]?.moduleId;
    return (!!a && focusIds.has(a)) || (!!b && focusIds.has(b));
  }

  // короткое читаемое имя точки: «Модуль · подпись»
  const pointName = (pid: string): string => {
    const pt = pointMap[pid];
    if (!pt) return pid;
    const owner = pickups.find((p) => p.id === pt.moduleId)?.name ?? modules.find((m) => m.id === pt.moduleId)?.title ?? '';
    return `${owner} ${pt.label}`;
  };

  // безопасный захват указателя: на синтетических событиях setPointerCapture кидает NotFoundError
  const grab = (e: { target: EventTarget | null; pointerId: number; preventDefault?: () => void }) => {
    try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer — не критично */ }
    e.preventDefault?.(); // не выделять текст/не таскать нативные объекты при драге ручек
  };

  function onPointEnter(e: React.MouseEvent, title: string, desc?: string) {    setHover({ x: e.clientX, y: e.clientY, title, desc });
  }
  function onPointMove(e: React.MouseEvent) {
    setHover((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : null));
  }
  function onPointLeave() { setHover(null); }

  // ---- pickup rendering ----
  function renderPickup(pickup: PickupInst, cx: number, oy = 0) {
    const type = pickup.type;
    const leads = effLayout.points.filter((p) => p.moduleId === pickup.id);
    const bodyTop = 40 + oy, bodyBot = 156 + oy;
    const coilDX = type === 'humbucker' || type === 'active' ? 26 : type === 'rail' ? 12 : 0;
    const active = sim.active.includes(pickup.id) && showSignal && vstyle.highlightOn;
    const els: React.ReactElement[] = [];
    if (active) {
      const gh = type === 'humbucker' || type === 'active' ? 68 : type === 'rail' ? 42 : 40;
      els.push(<rect key="glow" x={cx - gh} y={bodyTop - 10} width={gh * 2} height={bodyBot - bodyTop + 20} rx={18} fill="#f59e0b" opacity={Math.min(0.9, vstyle.glow * 0.64)} />);
    }

    // body
    if (type === 'single' || type === 'p90') {
      const w = type === 'p90' ? 66 : 46;
      els.push(<rect key="body" x={cx - w / 2} y={bodyTop} width={w} height={bodyBot - bodyTop} rx={10} fill={type === 'p90' ? '#1a1410' : '#141b2d'} stroke={active ? '#f59e0b' : '#3a4256'} strokeWidth={active ? 2.5 : 1.5} />);
      for (let i = 0; i < 6; i++) {
        const py = bodyTop + 18 + i * ((bodyBot - bodyTop - 32) / 5);
        els.push(<circle key={'p' + i} cx={cx} cy={py} r={3.4} fill="#d6d9e0" />);
      }
    } else if (type === 'rail') {
      els.push(<rect key="body" x={cx - 28} y={bodyTop} width={56} height={bodyBot - bodyTop} rx={10} fill="#141b2d" stroke={active ? '#f59e0b' : '#3a4256'} strokeWidth={active ? 2.5 : 1.5} />);
      els.push(<rect key="bl1" x={cx - 16} y={bodyTop + 16} width={7} height={bodyBot - bodyTop - 32} rx={3} fill="#c7ccd6" />);
      els.push(<rect key="bl2" x={cx + 9} y={bodyTop + 16} width={7} height={bodyBot - bodyTop - 32} rx={3} fill="#c7ccd6" />);
    } else {
      // humbucker / hum2 / active
      const w = 100;
      els.push(<rect key="ear1" x={cx - w / 2 - 12} y={bodyTop + 30} width={14} height={bodyBot - bodyTop - 60} rx={4} fill="#20283a" stroke="#3a4256" />);
      els.push(<rect key="ear2" x={cx + w / 2 - 2} y={bodyTop + 30} width={14} height={bodyBot - bodyTop - 60} rx={4} fill="#20283a" stroke="#3a4256" />);
      els.push(<rect key="body" x={cx - w / 2} y={bodyTop} width={w} height={bodyBot - bodyTop} rx={8} fill={type === 'active' ? '#0e0e0e' : '#161d2f'} stroke={active ? '#f59e0b' : '#3a4256'} strokeWidth={active ? 2.5 : 1.5} />);
      if (type === 'active') {
        els.push(<rect key="cov" x={cx - w / 2 + 8} y={bodyTop + 10} width={w - 16} height={bodyBot - bodyTop - 20} rx={6} fill="#111" stroke="#2a2a2a" />);
      } else {
        for (let col = 0; col < 2; col++) {
          const px = col === 0 ? cx - 26 : cx + 26;
          for (let i = 0; i < 6; i++) {
            const py = bodyTop + 18 + i * ((bodyBot - bodyTop - 32) / 5);
            els.push(<circle key={'p' + col + i} cx={px} cy={py} r={3.2} fill={col === 0 ? '#cfd3db' : '#b9bdc7'} />);
          }
        }
      }
    }

    // lead tails
    for (const lead of leads) {
      const ox = cx + (lead.coil === 'A' ? -coilDX : lead.coil === 'B' ? coilDX : 0);
      els.push(
        <path key={'tail' + lead.id} d={`M ${ox} ${bodyBot} C ${ox} ${bodyBot + 14}, ${lead.x} ${lead.y - 18}, ${lead.x} ${lead.y}`}
          stroke={displayColor(lead.color)} strokeWidth={2.2} fill="none" opacity={0.9} />,
      );
    }

    return (
      <g key={pickup.id}>
        {els}
        {view === 'free' && (
          <rect x={cx - 52} y={bodyTop - 16} width={104} height={bodyBot - bodyTop + 24} fill="transparent" style={{ cursor: 'move' }}
            onPointerDown={(e) => { grab(e); const base = freePos[pickup.id] || { x: 0, y: 0 }; dragRef.current = { type: 'move', id: pickup.id, startY: e.clientY, startVal: 0, startX: e.clientX, baseX: base.x, baseY: base.y }; }} />
        )}
        <text x={cx} y={bodyTop - 10} textAnchor="middle" fontSize={12} fill={active ? '#f59e0b' : '#cbd5e1'} fontWeight={active ? 700 : 600} style={{ pointerEvents: 'none' }}>{pickup.name}{active ? ' ●' : ''}</text>
      </g>
    );
  }

  // ---- module rendering ----
  function renderModule(m: ModuleInst, cardX: number, cardW: number, oy = 0) {
    const cxC = cardX + cardW / 2;
    const cardY = 392 + oy; // верх опущен на 14px: после переезда корешка вниз сверху был пустой отступ
    const els: React.ReactElement[] = [];
    els.push(<rect key="card" x={cardX} y={cardY} width={cardW} height={216} rx={12} fill="#111827" stroke="#1f2937" strokeWidth={1.5} />);
    // весь корешок (плашка, название, закрытие, перетаскивание) — ВНИЗУ блока, отдельным слоем поверх проводов

    const widgetY = (m.kind === 'tonepp' ? 530 : 508) + oy;
    if (m.kind === 'switch5' || m.kind === 'switch3') {
      // closure arcs for current position (в зазоре между рядами контактов)
      const lugRows = effLayout.points.filter((q) => q.moduleId === m.id && q.row !== undefined).map((q) => q.row!);
      const maxRow = lugRows.length ? Math.max(...lugRows) : 0;
      const groups = m.switchMatrix?.[switchPos] || [];
      groups.forEach((grp, gi) => {
        for (let i = 1; i < grp.length; i++) {
          const a = pointMap[`${m.id}-${grp[0]}`]; const b = pointMap[`${m.id}-${grp[i]}`];
          if (a && b) {
            const r = a.row ?? 0;
            const dir = r < maxRow ? 1 : r > 0 ? -1 : 1; // ряд с рядом ниже — дуга вниз в зазор; последний ряд — вверх
            els.push(<path key={`arc${gi}-${i}`} d={`M ${a.x} ${a.y + 8 * dir} Q ${(a.x + b.x) / 2} ${a.y + 30 * dir} ${b.x} ${b.y + 8 * dir}`} stroke="#f59e0b" strokeWidth={2} fill="none" opacity={0.8} strokeDasharray="3 3" />);
          }
        }
      });
      // lever track
      const trackX = cardX + 20, trackW = cardW - 40, trackY = widgetY + 20;
      els.push(<rect key="trkhit" x={trackX - 8} y={trackY - 16} width={trackW + 16} height={32} fill="transparent"
        style={{ cursor: 'ew-resize' }}
        onPointerDown={(e) => { grab(e); dragRef.current = { type: 'lever', startY: e.clientY, startVal: switchPos }; const svgX = clientToSvg(e.clientX, e.clientY).x; let pos = Math.round(((svgX - trackX) / trackW) * (positions - 1)) + 1; pos = Math.max(1, Math.min(positions, pos)); setSwitchPos(pos); }} />);
      els.push(<line key="trk" x1={trackX} y1={trackY} x2={trackX + trackW} y2={trackY} stroke="#374151" strokeWidth={4} strokeLinecap="round" style={{ pointerEvents: 'none' }} />);
      for (let i = 1; i <= positions; i++) {
        const tx = trackX + (trackW * (i - 1)) / (positions - 1);
        els.push(<text key={'pl' + i} x={tx} y={trackY + 22} textAnchor="middle" fontSize={10} fill="#6b7280">{i}</text>);
      }
      const hx = trackX + (trackW * (switchPos - 1)) / (positions - 1);
      els.push(<rect key="lever" x={hx - 6} y={trackY - 13} width={12} height={26} rx={3} fill="#f59e0b" stroke="#fde047" strokeWidth={1} style={{ pointerEvents: 'none' }} />);
      els.push(<text key="lbl" x={cxC} y={widgetY + 76} textAnchor="middle" fontSize={9.5} fill="#94a3b8">вид со стороны пайки — тяни рычаг</text>);
    } else if (m.kind === 'pushpull' || m.kind === 'tonepp') {
      const upA = pullUp;
      // замыкания DPDT: общий (средний пин колонки) ↔ верх (вытянут) или низ (утоплен).
      // Пины вертикальные колонками → дуга bulge наружу от колонки
      ['l', 'r'].forEach((side) => {
        const mid = pointMap[`${m.id}-${side}m`];
        const tgt = pointMap[`${m.id}-${side}${upA ? 't' : 'b'}`];
        if (mid && tgt) {
          const d = Math.abs(tgt.x - mid.x) < 2
            ? `M ${mid.x} ${mid.y} Q ${mid.x + (side === 'l' ? -16 : 16)} ${(mid.y + tgt.y) / 2} ${tgt.x} ${tgt.y}`
            : `M ${mid.x} ${mid.y} Q ${(mid.x + tgt.x) / 2} ${mid.y - 7} ${tgt.x} ${tgt.y}`;
          els.push(<path key={'ppa' + side} d={d} stroke="#8b5cf6" strokeWidth={2} fill="none" strokeDasharray="3 3" opacity={0.85} />);
        }
      });
      const px = m.kind === 'tonepp' ? cxC + 45 : cxC; // у совмещённого модуля шток справа, ручка тона слева
      if (m.kind === 'tonepp') {
        const val = getKnob(m.id);
        const theta = (-135 + (val / 10) * 270) * Math.PI / 180;
        const kx = cxC - 45;
        const iy = (widgetY + 20) - Math.cos(theta) * 15;
        els.push(<g key="knob" style={{ cursor: 'ns-resize' }}
          onPointerDown={(e) => { grab(e); dragRef.current = { type: 'knob', id: m.id, startY: e.clientY, startVal: getKnob(m.id) }; }}>
          <circle cx={kx} cy={widgetY + 20} r={24} fill="#1e293b" stroke={m.accent} strokeWidth={2} />
          <line x1={kx} y1={widgetY + 20} x2={kx + Math.sin(theta) * 15} y2={iy} stroke={m.accent} strokeWidth={3} strokeLinecap="round" />
          <text x={kx} y={widgetY + 25} textAnchor="middle" fontSize={11} fill="#e2e8f0" fontWeight={700} style={{ pointerEvents: 'none' }}>{val.toFixed(1)}</text>
          <text x={kx} y={widgetY + 60} textAnchor="middle" fontSize={9.5} fill="#94a3b8">тон ↕</text>
        </g>);
      }
      els.push(<g key="plunger" style={{ cursor: 'pointer' }} onClick={() => setPullUp((v) => !v)}>
        <rect x={px - 16} y={widgetY - 6} width={32} height={52} rx={6} fill="transparent" />
        <rect x={px - 14} y={widgetY} width={28} height={upA ? 20 : 40} rx={5} fill="#2a2140" stroke="#8b5cf6" />
        <text x={px} y={widgetY + 58} textAnchor="middle" fontSize={9.5} fill="#a78bfa">{m.kind === 'tonepp' ? (upA ? 'вверх' : 'вниз') : (upA ? 'вытянут — клик' : 'утоплен — клик')}</text>
      </g>);
    } else if (m.kind === 'volume' || m.kind === 'tone') {
      {
        const val = getKnob(m.id);
        const theta = (-135 + (val / 10) * 270) * Math.PI / 180;
        const ix = cxC + Math.sin(theta) * 15;
        const iy = (widgetY + 20) - Math.cos(theta) * 15;
        els.push(<g key="knob" style={{ cursor: 'ns-resize' }}
          onPointerDown={(e) => { grab(e); dragRef.current = { type: 'knob', id: m.id, startY: e.clientY, startVal: getKnob(m.id) }; }}>
          <circle cx={cxC} cy={widgetY + 20} r={24} fill="#1e293b" stroke={m.accent} strokeWidth={2} />
          <line x1={cxC} y1={widgetY + 20} x2={ix} y2={iy} stroke={m.accent} strokeWidth={3} strokeLinecap="round" />
        </g>);
        els.push(<text key="kv" x={cxC} y={widgetY + 25} textAnchor="middle" fontSize={11} fill="#e2e8f0" fontWeight={700} style={{ pointerEvents: 'none' }}>{val.toFixed(1)}</text>);
        els.push(<text key="kl" x={cxC} y={widgetY + 60} textAnchor="middle" fontSize={9.5} fill="#94a3b8">{m.kind === 'volume' ? 'громкость (тяни ↕)' : 'тон (тяни ↕)'}</text>);
      }
    } else if (m.kind === 'jack') {
      els.push(<rect key="jk" x={cxC - 30} y={widgetY} width={60} height={26} rx={13} fill="#1e293b" stroke={m.accent} strokeWidth={2} />);
      els.push(<circle key="jt" cx={cxC - 16} cy={widgetY + 13} r={6} fill={m.accent} />);
      els.push(<circle key="js" cx={cxC + 14} cy={widgetY + 13} r={6} fill="#6b7280" />);
    } else if (m.kind === 'battery') {
      els.push(<rect key="bt" x={cxC - 20} y={widgetY} width={40} height={54} rx={6} fill="#0b3d2e" stroke={m.accent} strokeWidth={2} />);
      els.push(<rect key="btc" x={cxC - 8} y={widgetY - 6} width={16} height={6} rx={2} fill={m.accent} />);
      els.push(<text key="b9" x={cxC} y={widgetY + 32} textAnchor="middle" fontSize={13} fill="#6ee7b7" fontWeight={700}>9V</text>);
    } else {
      els.push(<rect key="gx" x={cxC - 24} y={widgetY} width={48} height={40} rx={6} fill="#1e293b" stroke={m.accent} strokeWidth={2} />);
    }

    return <g key={m.id} opacity={focusOn && !m.focus ? 0.5 : 1}>{els}</g>;
  }

  function renderPointEl(pt: typeof layout.points[number]) {
    const sel = selPoint === pt.id;
    const isGround = pt.ground;
    const reachable = showSignal && sim.reachable.has(pt.id);
    const probePicked = panel === 'probe' && (pt.id === probeSel.a || pt.id === probeSel.b);
    const probeInNet = panel === 'probe' && probeNetIds.has(pt.id);
    const stroke = probePicked ? '#22d3ee' : sel ? '#fde047' : reachable ? '#22c55e' : probeInNet ? '#155e75' : '#0c1222';
    const common = {
      onClick: () => handlePointClick(pt.id),
      onMouseEnter: (e: React.MouseEvent) => onPointEnter(e, pt.full || pt.label, pt.desc),
      onMouseMove: onPointMove,
      onMouseLeave: onPointLeave,
      style: { cursor: mode === 'edit' || panel === 'probe' ? 'pointer' : 'default' as const },
    };
    const rowBelow = pt.row !== undefined && effLayout.points.some((q) => q.moduleId === pt.moduleId && q.row !== undefined && q.row > pt.row!);
    const labelY = rowBelow ? pt.y - 13 : pt.y + 22;
    return (
      <g key={pt.id} {...common} opacity={focusOn && !focusIds.has(pt.moduleId) ? 0.5 : 1}>
        {isGround ? (
          <rect x={pt.x - 8} y={pt.y - 8} width={16} height={16} rx={2} fill={displayColor(pt.color)} stroke={stroke} strokeWidth={probePicked ? 3.5 : sel ? 3 : 2} />
        ) : (
          <circle cx={pt.x} cy={pt.y} r={probePicked ? 10 : 8} fill={displayColor(pt.color)} stroke={stroke} strokeWidth={probePicked ? 3.5 : sel ? 3 : 2} />
        )}
        <text x={pt.x} y={labelY} textAnchor="middle" fontSize={8.5} fill="#64748b">{pt.label}</text>
      </g>
    );
  }

  // путь провода: один расчёт на всё (толстый кабель, тонкая жила, подсветка, «!»)
  function wireD(w: Wire): string | null {
    const pf = pointMap[w.from]; const pt = pointMap[w.to];
    if (!pf || !pt) return null;
    const laneY = laneMap[w.id] ?? LANES[0];
    const dx1 = exits[`${w.id}|${w.from}`] ?? 0;
    const dx2 = exits[`${w.id}|${w.to}`] ?? 0;
    // «распорка» включена на каком-то модуле → считаем кривую с расталкиванием/обходом
    const spreadD = view === 'free' && spreadInfo
      ? spreadCurve(
          { x: pf.x, y: pf.y }, { x: pt.x, y: pt.y },
          {
            fanA: spreadInfo.fan[`${w.id}|${w.from}`] ?? 0,
            fanB: spreadInfo.fan[`${w.id}|${w.to}`] ?? 0,
            rayA: spreadInfo.ray[`${w.id}|${w.from}`],
            rayB: spreadInfo.ray[`${w.id}|${w.to}`],
            rectA: spreadInfo.rects.find((r) => r.id === pf.moduleId),
            rectB: spreadInfo.rects.find((r) => r.id === pt.moduleId),
            avoid: spreadInfo.rects.filter((r) => spreadInfo.spreadIds.has(r.id) && r.id !== pf.moduleId && r.id !== pt.moduleId),
          },
        )
      : null;
    return spreadD ?? (view === 'free'
      ? bezPath(pf.x, pf.y, pt.x, pt.y)
      : (dx1 || dx2)
        ? fannedOrtho(pf.x, pf.y, pt.x, pt.y, laneY, dx1, dx2)
        : orthoPath(pf.x, pf.y, pt.x, pt.y, laneY));
  }

  function renderWireEl(w: Wire, idx: number) {
    if (w.disabled) return null;
    const pf = pointMap[w.from]; const pt = pointMap[w.to];
    if (!pf || !pt) return null;
    const laneY = laneMap[w.id] ?? LANES[0];
    const d = wireD(w);
    if (!d) return null;
    const badgeY = view === 'free' ? (pf.y + pt.y) / 2 : laneY;
    // Штриховка. Режим «чередование» (stagger): у проводов РАВНЫЕ сегменты, и второй
    // провод сдвинут ровно на длину сегмента. Период = 2·S, значит штрих одного провода
    // попадает точно в пропуск другого → цвета чередуются встык (красный-оранжевый-красный),
    // а ползунок «длина сегмента» меняет длину каждого сегмента, не ломая чередование.
    // Обычный режим: сплошная пунктирная линия провода (сегмент/промежуток как задано).
    const segLen = Math.max(2, vstyle.dashLen);
    const altOn = vstyle.dashOn && vstyle.stagger;
    const period = altOn ? segLen * 2 : Math.max(2, vstyle.dashLen + vstyle.gapLen);
    // фаза: 0 или длина сегмента — раскраска считается по реальной близости путей (см. useEffect),
    // поэтому соседние провода всегда в противоположных половинах периода
    const dashOff = altOn ? (wireParity[w.id] ?? ((wireOrder[w.id] ?? 0) % 2)) * segLen : 0;
    const colors = netColors[w.id] || [w.color];
    // «коротят» — цепь собрала 2+ разных цвета (см. shortInfo)
    const shortColors = shortInfo[w.id] ?? null;
    const isShort = !!shortColors && shortColors.length >= 2 && vstyle.stripeSameNode;
    const sel = selWire === w.id;
    const live = showSignal && vstyle.highlightOn && sim.reachable.has(w.from) && sim.reachable.has(w.to);
    const stroke = displayColor(w.color, vstyle.bright);
    // цвета цепи по кругу: у каждого провода «закороченной» цепи один и тот же полосатый вид
    const altColors = isShort ? shortColors!.map((c) => displayColor(c, vstyle.bright)) : null;
    const gapSeg = Math.max(1, vstyle.gapLen);
    const stripeStep = segLen + gapSeg;
    const stripePeriod = altColors ? altColors.length * stripeStep : 0;
    const dashArr = vstyle.dashOn
      ? (altOn ? `${segLen} ${segLen}` : `${vstyle.dashLen} ${vstyle.gapLen}`)
      : undefined;
    // «корпус»: на провод, связанный с массой, сверху кладётся общая штриховка
    const isGroundWire = !!groundWires[w.id];
    const hatchDash = isShort ? `${segLen} ${stripePeriod - segLen}` : dashArr;
    const hatchOff = isShort ? 0 : dashOff;
    return (
      <g key={w.id} onClick={() => handleWireClick(w.id)} style={{ cursor: mode === 'edit' ? 'pointer' : 'default' }} opacity={isWireFocused(w) ? 1 : 0.5}>
        <path d={d} stroke="transparent" strokeWidth={14} fill="none" />
        {panel === 'probe' && probeNetIds.has(w.from) ? (
          <path d={d} stroke="#22d3ee" strokeWidth={vstyle.width + 7} fill="none" opacity={0.4} strokeLinecap="round" />
        ) : null}
        {live ? <path d={d} stroke="#f59e0b" strokeWidth={vstyle.width + 5} fill="none" opacity={vstyle.glow} strokeLinecap="round" /> : null}
        {isShort && vstyle.showKZ ? (() => {
          // «возможное КЗ»: раньше рисовали пунктир вторым цветом ПОВЕРХ провода — выглядело
          // как второй провод и мешало читать. Теперь — компактный значок «!» на 35% длины.
          const kx = pf.x + (pt.x - pf.x) * 0.35;
          const ky = pf.y + (pt.y - pf.y) * 0.35;
          return (
            <g style={{ pointerEvents: 'none' }}>
              <circle cx={kx} cy={ky} r={7} fill="#78350f" stroke="#f59e0b" strokeWidth={1.5} />
              <text x={kx} y={ky + 3.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fcd34d">!</text>
              <title>{`ВОЗМОЖНОЕ КЗ: в цепи цвета ${colors.join(', ')}`}</title>
            </g>
          );
        })() : null}
        {isShort && altColors && vstyle.dashOn ? (
          <>
            {/* КОРОТЯТ: одна линия, сегменты по кругу чередуют ВСЕ цвета цепи.
                Каждый цвет — своя дорожка «сегмент + пропуск», сдвинутая на шаг,
                поэтому пропуски одного цвета заполняются следующим цветом:
                красный-прозрачный-белый-прозрачный-красный-… */}
            {altColors.map((col, k) => (
              <path key={`${w.id}-c${k}`} d={d} data-wire-id={k === 0 ? w.id : undefined}
                stroke={col} strokeWidth={sel ? vstyle.width + 1.5 : vstyle.width} fill="none"
                opacity={w.verified ? 1 : 0.95}
                strokeDasharray={`${segLen} ${stripePeriod - segLen}`} strokeDashoffset={k * stripeStep} strokeLinecap="butt"
                style={{ ['--dash-period' as string]: stripePeriod, mixBlendMode: vstyle.blend as React.CSSProperties['mixBlendMode'] }}
                className={mode === 'sim' ? 'animate-dash' : undefined}>
                {k === 0 ? (
                  <title>{`${pointMap[w.from]?.full || w.from} → ${pointMap[w.to]?.full || w.to} · КОРОТИТ: цепь с цветами ${shortColors!.join(', ')}${w.verified ? ' ✓ проверено' : ''}`}</title>
                ) : null}
              </path>
            ))}
          </>
        ) : (
          <path d={d} data-wire-id={w.id} stroke={stroke} strokeWidth={sel ? vstyle.width + 1.5 : vstyle.width} fill="none" opacity={w.verified ? 1 : 0.95}
            strokeDasharray={dashArr} strokeDashoffset={dashOff} strokeLinecap="round"
            style={{ ['--dash-period' as string]: period, mixBlendMode: vstyle.blend as React.CSSProperties['mixBlendMode'] }}
            className={mode === 'sim' && vstyle.dashOn ? 'animate-dash' : undefined}>
            <title>{`${pointMap[w.from]?.full || w.from} → ${pointMap[w.to]?.full || w.to}${w.verified ? ' ✓ проверено' : ''}`}</title>
          </path>
        )}
        {isGroundWire ? (
          <path d={d} stroke={`url(#gw-hatch-${w.id})`} strokeWidth={vstyle.width} fill="none"
            strokeDasharray={hatchDash} strokeDashoffset={hatchOff} strokeLinecap={isShort ? 'butt' : 'round'}
            style={{ pointerEvents: 'none', mixBlendMode: 'normal' }}>
            <title>{`связан с корпусом (массой)`}</title>
          </path>
        ) : null}
        {w.verified && vstyle.showVerified ? (
          <g>
            <circle cx={(pf.x + pt.x) / 2} cy={badgeY} r={4.9} fill="#065f46" stroke="#22c55e" strokeWidth={1.4} />
            <path d={`M ${(pf.x + pt.x) / 2 - 2.1} ${badgeY} l 1.4 1.4 l 2.8 -2.8`} stroke="#22c55e" strokeWidth={1.15} fill="none" />
          </g>
        ) : null}
        {sel ? <path d={d} stroke="#fde047" strokeWidth={1} fill="none" strokeDasharray="2 3" /> : null}
      </g>
    );
  }

  const selWireObj = wires.find((w) => w.id === selWire);
  const selPointObj = selPoint ? pointMap[selPoint] : null;

  return (
    <div className="h-screen flex flex-col overflow-hidden select-none [&_input]:select-text [&_textarea]:select-text bg-[#0c1222] text-slate-200" onDragStart={(e) => e.preventDefault()}>
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-800 bg-[#0e1526] sticky top-0 z-20">
        <select value={presetId} onChange={(e) => loadPreset(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm text-amber-300">
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>

        <button onClick={() => setMode((m) => (m === 'edit' ? 'sim' : 'edit'))}
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 ${mode === 'sim' ? 'bg-green-600 text-white' : 'bg-slate-800 text-slate-300'}`}>
          <Zap size={13} /> {mode === 'sim' ? 'Симуляция' : 'Правка'}
        </button>

        <div className="flex items-center gap-1">
          <select value={ampId} onChange={(e) => setAmpId(e.target.value)} title="Тембр / усилитель"
            className="bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-xs text-amber-200 max-w-[190px]">
            {AMPS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={riffId} onChange={(e) => setRiffId(e.target.value)} title="Что играется"
            className="bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-200 max-w-[190px]">
            {RIFFS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} title="Скорость"
            className="bg-slate-800 border border-slate-700 rounded px-1 py-1 text-xs text-slate-200">
            <option value={0.5}>½×</option>
            <option value={0.75}>¾×</option>
            <option value={1}>1×</option>
          </select>
          {!soundOn ? (
            <button onClick={playSound} title="Играть по кругу"
              className={`px-2 py-1 rounded text-xs flex items-center gap-1 ${muted ? 'bg-slate-800 text-slate-500' : 'bg-amber-500 text-black font-semibold'}`}>
              <Play size={13} /> Звук
            </button>
          ) : (
            <button onClick={stopSound} title="Остановить"
              className="px-2 py-1 rounded text-xs bg-rose-600 text-white flex items-center gap-1">
              <Volume2 size={13} /> стоп
            </button>
          )}
        </div>
        {muted && <span className="text-xs text-rose-400">нет пути к джеку — тишина</span>}

        <div className="flex items-center gap-1 ml-auto">
          <div className="flex rounded overflow-hidden border border-slate-700 mr-1">
            <button onClick={() => setView('static')} title="Статичная раскладка: датчики сверху, модули снизу, провода идут по дорожкам"
              className={`px-2 py-1 text-xs ${view === 'static' ? 'bg-amber-500 text-black font-semibold' : 'bg-slate-800 text-slate-300'}`}>Static</button>
            <button onClick={() => setView('free')} title="Свободная раскладка: таскай датчики и модули мышкой, провода — плавные кривые"
              className={`px-2 py-1 text-xs ${view === 'free' ? 'bg-amber-500 text-black font-semibold' : 'bg-slate-800 text-slate-300'}`}>Free</button>
          </div>
          {view === 'free' && (
            <button onClick={() => setFreePos({})} title="Сбросить свободную раскладку"
              className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 mr-1"><RotateCcw size={13} /></button>
          )}
          <button onClick={() => setShowAddMod((v) => !v)} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 flex items-center gap-1"><Plus size={13} />Модуль</button>
          <button onClick={() => setShowNotes((v) => !v)} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 flex items-center gap-1"><StickyNote size={13} />Заметки</button>
          <button onClick={() => setShowEquip((v) => !v)} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 flex items-center gap-1"><Settings2 size={13} />Оборуд.</button>
          <button onClick={exportPNG} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300" title="PNG"><Download size={13} /></button>
          <button onClick={exportJSON} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300" title="Экспорт JSON"><Save size={13} /></button>
          <label className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 cursor-pointer" title="Импорт JSON">
            <Upload size={13} /><input type="file" accept="application/json" onChange={importJSON} className="hidden" />
          </label>
        </div>
      </div>

      {/* строка 2 шапки: управление схемой и фишки */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-slate-800 bg-[#0b1120] sticky top-[41px] z-20">
        <span className="text-[10px] text-slate-500 uppercase tracking-wide mr-1">Позиция:</span>
        <div className="flex items-center gap-1">
          {Array.from({ length: positions }, (_, i) => i + 1).map((n) => (
            <button key={n} onClick={() => setSwitchPos(n)}
              className={`w-6 h-6 rounded text-xs font-bold ${switchPos === n ? 'bg-amber-500 text-black' : 'bg-slate-800 text-slate-400'}`}>{n}</button>
          ))}
        </div>
        {modules.some((m) => m.kind === 'pushpull' || m.kind === 'tonepp') && (
          <button onClick={() => setPullUp((v) => !v)} title="Шток push-pull: вытянут = отсечка"
            className={`px-2 py-1 rounded text-xs ${pullUp ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
            Шток: {pullUp ? 'вытянут' : 'утоплен'}
          </button>
        )}
        <button onClick={() => setVstyle((s) => ({ ...s, mirror: !s.mirror }))} title="Вид со стороны пайки (щиток перевёрнут) или спереди"
          className={`px-2 py-1 rounded text-xs ${vstyle.mirror ? 'bg-sky-700 text-white' : 'bg-slate-800 text-slate-400'}`}>
          Зеркало: {vstyle.mirror ? 'спереди' : 'пайка'}
        </button>

        <span className="w-px h-5 bg-slate-700 mx-1" />

        <button onClick={() => setPanel((p) => (p === 'solder' ? 'none' : 'solder'))} title="Чек-лист: что паять и в каком порядке, с галочками"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 ${panel === 'solder' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}`}>
          <ListChecks size={13} /> Пайка
        </button>
        <button onClick={() => setPanel((p) => (p === 'check' ? 'none' : 'check'))} title="Проверка ДО пайки: что играет на каждой позиции, висящие массы, работает ли отсечка"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 relative ${panel === 'check' ? 'bg-amber-500 text-black' : 'bg-slate-800 text-slate-300'}`}>
          <ClipboardCheck size={13} /> Проверка
          {checks.problems.length > 0 && panel !== 'check' && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center font-bold">{checks.problems.length}</span>
          )}
        </button>
        <button onClick={() => { setPanel((p) => { const np = p === 'probe' ? 'none' : 'probe'; if (np === 'none') setProbeSel({ a: null, b: null }); return np; }); }} title="Мультиметр: кликни две точки — покажет, соединены ли они (учитывая переключатели и шток)"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 ${panel === 'probe' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300'}`}>
          <Ruler size={13} /> Мультиметр
        </button>
        <button onClick={() => setShowHelp(true)} title="Как паять датчики и отсечку — распиновка, порядок, проверка"
          className="px-2 py-1 rounded text-xs flex items-center gap-1 bg-slate-800 text-slate-300">
          <HelpCircle size={13} /> Как паять
        </button>
        <button onClick={() => setVstyle((s) => ({ ...s, showVerified: !s.showVerified }))}
          title="Показать/скрыть галочки «проверено» на проводах"
          className={`px-2 py-1 rounded text-xs flex items-center gap-1 ${vstyle.showVerified ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-400'}`}>
          <Check size={13} /> Галочки
        </button>

        <span className="ml-auto flex items-center gap-2">
          <span className="text-[10px] text-slate-500 uppercase tracking-wide">Масштаб</span>
          <input type="range" min={50} max={150} step={5} value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            title="Масштаб полотна: 100% — вписать в экран; меньше/больше — по вкусу"
            className="w-24 accent-amber-500" />
          <span className="text-xs text-slate-400 w-10 text-right">{zoom}%</span>
        </span>
      </div>

      {/* add-module menu */}
      {showAddMod && (
        <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex flex-wrap gap-2">
          {ADD_MODULE_OPTIONS.map((o) => (
            <button key={o.kind} onClick={() => addModule(o.kind)} className="px-2 py-1 rounded text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1">
              {o.kind === 'battery' ? <Battery size={13} /> : o.kind === 'jack' ? <Cable size={13} /> : <Plus size={12} />}{o.label}
            </button>
          ))}
        </div>
      )}

      {/* pickup type selectors */}
      <div className="px-3 py-2 bg-[#0e1526] border-b border-slate-800 flex flex-wrap items-center gap-3">
        <span className="text-xs text-slate-500 uppercase">Звукосниматели:</span>
        {pickups.map((p) => (
          <div key={p.id} className="flex items-center gap-1 bg-slate-800/50 rounded px-2 py-1">
            <span className="text-xs text-slate-400 max-w-[110px] truncate">{p.name}</span>
            <select value={p.type} onChange={(e) => setPickupType(p.id, e.target.value as PickupType)}
              className="bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-xs text-slate-200">
              {PICKUP_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <button onClick={() => deletePickup(p.id)} className="text-slate-500 hover:text-red-400"><X size={13} /></button>
          </div>
        ))}
        <button onClick={addPickup} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 flex items-center gap-1"><Plus size={12} />датчик</button>

        {/* --- visual-style dropdown (right side) --- */}
        <div className="relative ml-auto">
          <button onClick={() => setShowStyle((v) => !v)} title="Настройки отрисовки: штрих, яркость, наложение, подсветка активных"
            className={`px-2 py-1 rounded text-xs flex items-center gap-1 border ${showStyle ? 'bg-amber-500 text-black border-amber-500 font-semibold' : 'bg-slate-800 text-slate-300 border-slate-700'}`}>
            <SlidersHorizontal size={13} /> Вид проводов
          </button>
          {showStyle && (
            <div className="absolute right-0 top-full mt-1 z-40 w-[280px] bg-[#0e1526] border border-slate-700 rounded-lg shadow-2xl p-3 text-xs text-slate-300 space-y-2.5">
              <div className="text-amber-300 font-semibold uppercase tracking-wide text-[10px]">Ориентация контактов</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vstyle.mirror} onChange={(e) => setVstyle((s) => ({ ...s, mirror: e.target.checked }))} />
                <span>Зеркалить контакты (вид спереди)</span>
              </label>
              <div className="text-[10px] text-slate-500">по умолчанию — вид со стороны пайки (перевёрнутый щиток)</div>

              <div className="text-amber-300 font-semibold uppercase tracking-wide text-[10px]">Подсветка активных</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vstyle.highlightOn} onChange={(e) => setVstyle((s) => ({ ...s, highlightOn: e.target.checked }))} />
                <span>Подсвечивать активные датчики и провода</span>
              </label>
              <div>
                <div className="flex justify-between"><span>Яркость свечения</span><span className="text-slate-500">{Math.round(vstyle.glow * 100)}%</span></div>
                <input type="range" min={0.08} max={0.7} step={0.02} value={vstyle.glow} disabled={!vstyle.highlightOn}
                  onChange={(e) => setVstyle((s) => ({ ...s, glow: Number(e.target.value) }))} className="w-full accent-amber-500" />
              </div>

              <div className="border-t border-slate-800 pt-2 text-amber-300 font-semibold uppercase tracking-wide text-[10px]">Штрих проводов</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vstyle.dashOn} onChange={(e) => setVstyle((s) => ({ ...s, dashOn: e.target.checked }))} />
                <span>Пунктир (выкл. = сплошная линия)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vstyle.stagger} onChange={(e) => setVstyle((s) => ({ ...s, stagger: e.target.checked }))} />
                <span>Чередование цветов (равные сегменты)</span>
              </label>
              <div className="text-[10px] text-slate-500 -mt-1">включено: провода на одной трассе идут встык разными цветами</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vstyle.stripeSameNode} onChange={(e) => setVstyle((s) => ({ ...s, stripeSameNode: e.target.checked }))} />
                <span>Полосатые провода одного узла (КЗ)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vstyle.showKZ} onChange={(e) => setVstyle((s) => ({ ...s, showKZ: e.target.checked }))} />
                <span>Значки «возможное КЗ»</span>
              </label>
              <div>
                <div className="flex justify-between"><span>Длина сегмента</span><span className="text-slate-500">{vstyle.dashLen}</span></div>
                <input type="range" min={4} max={48} step={1} value={vstyle.dashLen} disabled={!vstyle.dashOn}
                  onChange={(e) => setVstyle((s) => ({ ...s, dashLen: Number(e.target.value) }))} className="w-full accent-amber-500" />
              </div>
              <div>
                <div className="flex justify-between"><span>Промежуток</span><span className="text-slate-500">{vstyle.stagger && vstyle.dashOn ? '= сегменту' : vstyle.gapLen}</span></div>
                <input type="range" min={2} max={36} step={1} value={vstyle.gapLen} disabled={!vstyle.dashOn || vstyle.stagger}
                  onChange={(e) => setVstyle((s) => ({ ...s, gapLen: Number(e.target.value) }))} className="w-full accent-amber-500" />
              </div>
              <div>
                <div className="flex justify-between"><span>Толщина</span><span className="text-slate-500">{vstyle.width}</span></div>
                <input type="range" min={2} max={9} step={0.5} value={vstyle.width}
                  onChange={(e) => setVstyle((s) => ({ ...s, width: Number(e.target.value) }))} className="w-full accent-amber-500" />
              </div>
              <div>
                <div className="flex justify-between"><span>Яркость серых</span><span className="text-slate-500">{Math.round(vstyle.bright * 100)}%</span></div>
                <input type="range" min={0} max={0.7} step={0.02} value={vstyle.bright}
                  onChange={(e) => setVstyle((s) => ({ ...s, bright: Number(e.target.value) }))} className="w-full accent-amber-500" />
              </div>
              <div>
                <div className="mb-1">Наложение (смешивание на пересечениях)</div>
                <select value={vstyle.blend} onChange={(e) => setVstyle((s) => ({ ...s, blend: e.target.value as VizStyle['blend'] }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-slate-200">
                  <option value="normal">Обычное (перекрывают)</option>
                  <option value="screen">Свечение (screen)</option>
                  <option value="lighten">Осветление (lighten)</option>
                </select>
              </div>

              <div className="border-t border-slate-800 pt-2 flex items-center justify-between">
                <span className="text-[10px] text-emerald-400">✓ настройки сохраняются автоматически</span>
                <button onClick={() => setVstyle(DEFAULT_STYLE)} className="px-2 py-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 flex items-center gap-1"><RotateCcw size={12} />Сброс</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* wire color / selection bar */}
      {mode === 'edit' && (
        <div className="px-3 py-2 bg-slate-900/60 border-b border-slate-800 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Цвет:</span>
          {WIRE_COLORS.map((c) => (
            <button key={c.value} onClick={() => { setWireColor(c.value); if (selWire) updateWire(selWire, { color: c.value }); }}
              title={c.name} className="w-5 h-5 rounded-full border" style={{ background: displayColor(c.value), borderColor: wireColor === c.value ? '#fde047' : '#334155', borderWidth: wireColor === c.value ? 2 : 1 }} />
          ))}
          <input type="color" value={wireColor} onChange={(e) => { setWireColor(e.target.value); if (selWire) updateWire(selWire, { color: e.target.value }); }} className="w-7 h-6 bg-transparent" title="свой цвет" />

          {selPointObj && (
            <div className="flex items-center gap-2 ml-2">
              <span className="text-xs text-amber-300">точка: {selPointObj.full || selPointObj.label}</span>
              <button onClick={() => deletePointWires(selPointObj.id)} className="px-2 py-0.5 rounded text-xs bg-red-900/60 text-red-300">✕ удалить провода точки</button>
            </div>
          )}
          {selWireObj && (
            <div className="flex items-center gap-2 ml-2">
              <span className="text-xs text-amber-300">провод</span>
              <button onClick={() => updateWire(selWireObj.id, { verified: !selWireObj.verified })} className="px-2 py-0.5 rounded text-xs bg-green-900/60 text-green-300 flex items-center gap-1"><Check size={11} />{selWireObj.verified ? 'проверен' : 'отметить'}</button>
              <button onClick={() => updateWire(selWireObj.id, { disabled: !selWireObj.disabled })} className="px-2 py-0.5 rounded text-xs bg-slate-700 text-slate-300">{selWireObj.disabled ? 'включить' : 'выключить'}</button>
              <button onClick={() => deleteWire(selWireObj.id)} className="px-2 py-0.5 rounded text-xs bg-red-900/60 text-red-300 flex items-center gap-1"><Trash2 size={11} />удалить</button>
            </div>
          )}
        </div>
      )}

      {/* canvas */}
      <div ref={canvasWrapRef} className="flex-1 min-h-0 relative overflow-hidden">
        <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: '100%', height: '100%', display: 'block', background: '#0c1222' }} className="block">
          <defs>
            {/* «корпус/масса»: 50% чёрная диагональная штриховка, повёрнутая по проводу —
                у всех корпусных проводов одинаковый рисунок независимо от их угла */}
            {wires.filter((w) => groundWires[w.id]).map((w) => (
              <pattern key={'hp' + w.id} id={`gw-hatch-${w.id}`} width="6" height="6" patternUnits="userSpaceOnUse"
                patternTransform={`rotate(${(wireAngle(w) + 45).toFixed(1)})`}>
                <rect width="6" height="6" fill="none" />
                <rect width="3" height="6" fill="#000000" />
              </pattern>
            ))}
          </defs>
          {view === 'static' && (
            <g>
              {/* channel band */}
              <rect x={0} y={240} width={layout.width} height={150} fill="#0a0f1c" opacity={0.5} />
              <text x={layout.width / 2} y={237} textAnchor="middle" fontSize={11} letterSpacing={4} fill="#1e293b">канал проводки</text>
            </g>
          )}

          {effLayout.puLayout.map((pl) => renderPickup(pl.pickup, pl.cx, view === 'free' ? ((pl as { oy?: number }).oy ?? 0) : 0))}
          {effLayout.modLayout.map((ml) => renderModule(ml.module, ml.cardX, ml.cardW, view === 'free' ? ((ml as { oy?: number }).oy ?? 0) : 0))}
          <g>{wires.map((w, i) => renderWireEl(w, i))}</g>
          {effLayout.points.map(renderPointEl)}
          {/* тонкая сплошная жила поверх кабеля: без пропусков, точно в центр точки пайки,
              отдельным слоем ВЫШЕ точек — всегда видно, куда именно приходит провод */}
          <g style={{ pointerEvents: 'none' }}>
            {wires.map((w) => {
              if (w.disabled) return null;
              const d = wireD(w);
              if (!d) return null;
              return (
                <path key={'core' + w.id} d={d} stroke={displayColor(w.color, vstyle.bright)}
                  strokeWidth={Math.max(1, Math.min(2, vstyle.width * 0.4))} fill="none" strokeLinecap="round"
                  opacity={isWireFocused(w) ? 0.95 : 0.48} />
              );
            })}
          </g>

          {/* весь корешок модуля ВНИЗУ блока: ярлык-язычок (нахлёст на карточку), зона перетаскивания, название, кнопка закрытия */}
          {effLayout.modLayout.map((ml) => {
            const oy = view === 'free' ? ((ml as { oy?: number }).oy ?? 0) : 0;
            const m = ml.module;
            const x = ml.cardX, w = ml.cardW, y0 = 378 + oy + 224, h = 32, r = 12;
            const tab = `M ${x} ${y0} H ${x + w} V ${y0 + h - r} Q ${x + w} ${y0 + h} ${x + w - r} ${y0 + h} H ${x + r} Q ${x} ${y0 + h} ${x} ${y0 + h - r} Z`;
            return (
              <g key={'ttl' + m.id}>
                <path d={tab} fill={tintDark('#111827', m.accent, 0.25)} style={{ pointerEvents: 'none' }} />
                {view === 'free' && (
                  <rect x={x} y={y0} width={w} height={h} fill="transparent" style={{ cursor: 'move' }}
                    onPointerDown={(e) => { grab(e); const base = freePos[m.id] || { x: 0, y: 0 }; dragRef.current = { type: 'move', id: m.id, startY: e.clientY, startVal: 0, startX: e.clientX, baseX: base.x, baseY: base.y }; }} />
                )}
                <text x={x + w / 2} y={y0 + 21} textAnchor="middle" fontSize={fitTitleSize(m.title, w)} fill={m.accent} fontWeight={700} opacity={focusOn && !m.focus ? 0.5 : 1} style={{ pointerEvents: 'none' }}>{m.title}</text>
                {/* распорка проводов: у точек расходятся, карточку обходят снаружи */}
                <g onClick={() => updateModule(m.id, { spread: !m.spread })} style={{ cursor: 'pointer' }}>
                  <circle cx={x + 16} cy={y0 - 13} r={8} fill={m.spread ? '#0e7490' : '#1e293b'} stroke={m.spread ? '#22d3ee' : '#334155'} strokeWidth={1.2} />
                  <text x={x + 16} y={y0 - 9.5} textAnchor="middle" fontSize={10} fontWeight={700} fill={m.spread ? '#a5f3fc' : '#94a3b8'} style={{ pointerEvents: 'none' }}>↔</text>
                  <title>Распорка проводов: расталкивает провода у точек и проводит чужие провода снаружи блока</title>
                </g>
                {/* акцент: этот модуль и его провода — ярко, остальные на 50% */}
                <g onClick={() => updateModule(m.id, { focus: !m.focus })} style={{ cursor: 'pointer' }}>
                  <circle cx={x + 38} cy={y0 - 13} r={8} fill={m.focus ? '#7c2d12' : '#1e293b'} stroke={m.focus ? '#fb923c' : '#334155'} strokeWidth={1.2} />
                  <text x={x + 38} y={y0 - 9.5} textAnchor="middle" fontSize={9} fontWeight={700} fill={m.focus ? '#fed7aa' : '#94a3b8'} style={{ pointerEvents: 'none' }}>◎</text>
                  <title>Акцент: оставить этот модуль и его провода яркими, остальные — на 50% прозрачнее</title>
                </g>
                {mode === 'edit' && (
                  <g onClick={() => deleteModule(m.id)} style={{ cursor: 'pointer' }}>
                    <circle cx={x + w - 14} cy={y0 + 16} r={8} fill="#7f1d1d" />
                    <path d={`M ${x + w - 17} ${y0 + 13} l 6 6 M ${x + w - 11} ${y0 + 13} l -6 6`} stroke="#fca5a5" strokeWidth={1.5} />
                  </g>
                )}
              </g>
            );
          })}

          {/* legend */}
          {view === 'static' && (
          <g>
            <rect x={10} y={642} width={layout.width - 20} height={36} rx={6} fill="#0e1526" stroke="#1e293b" />
            <text x={22} y={664} fontSize={10} fill="#64748b" fontWeight={700}>ОБОЗНАЧЕНИЯ:</text>
            <circle cx={150} cy={660} r={5} fill="#22c55e" /><text x={160} y={664} fontSize={10} fill="#94a3b8">— проверенное соединение</text>
            <line x1={310} y1={660} x2={340} y2={660} stroke="#ef4444" strokeWidth={3} strokeDasharray="6 6" /><text x={346} y={664} fontSize={10} fill="#94a3b8">— возможное КЗ (разные цвета в цепи)</text>
            <rect x={560} y={655} width={11} height={11} fill="#6b7280" /><text x={578} y={664} fontSize={10} fill="#94a3b8">— масса / корпус (земля)</text>
            <text x={770} y={664} fontSize={10} fill="#475569">наведи на точку или провод — появится подсказка</text>
          </g>
          )}
        </svg>
      </div>

      {/* sim status */}
      {mode === 'sim' && (
        <div className="px-3 py-2 bg-green-950/40 border-t border-green-900 text-sm text-green-300">
          Активны датчики: {sim.active.length ? sim.active.map((id) => pickups.find((p) => p.id === id)?.name || id).join(', ') : '— нет сигнала на выходе'}
        </div>
      )}

      {/* hover tooltip */}
      {hover && (
        <div className="fixed z-50 pointer-events-none bg-slate-900 border border-slate-600 rounded px-2 py-1 text-xs shadow-lg" style={{ left: hover.x + 12, top: hover.y + 12, maxWidth: 240 }}>
          <div className="text-amber-300 font-semibold">{hover.title}</div>
          {hover.desc && <div className="text-slate-400 mt-0.5">{hover.desc}</div>}
        </div>
      )}

      {/* notes panel */}
      {showNotes && (
        <div className="fixed right-3 top-28 z-40 w-80 bg-slate-900 border border-slate-700 rounded-lg p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2"><span className="text-sm font-semibold text-amber-300">Заметки</span><button onClick={() => setShowNotes(false)}><X size={15} className="text-slate-400" /></button></div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={8} className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-xs text-slate-200" />
        </div>
      )}

      {/* equipment panel */}
      {showEquip && (
        <div className="fixed right-3 top-28 z-40 w-96 max-h-[75vh] overflow-auto bg-slate-900 border border-slate-700 rounded-lg p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2"><span className="text-sm font-semibold text-amber-300">Оборудование и провода</span><button onClick={() => setShowEquip(false)}><X size={15} className="text-slate-400" /></button></div>

          <div className="text-xs text-slate-500 uppercase mb-1">Звукосниматели</div>
          {pickups.map((p) => (
            <div key={p.id} className="text-xs text-slate-300 mb-1">• {p.name} <span className="text-slate-500">({PICKUP_TYPES.find((t) => t.value === p.type)?.label}, {p.leads.length} пр.)</span></div>
          ))}

          <div className="text-xs text-slate-500 uppercase mb-1 mt-3">Модули</div>
          {modules.map((m) => (
            <div key={m.id} className="flex items-center justify-between text-xs text-slate-300 mb-1">
              <span>• {m.title} <span className="text-slate-500">({m.lugs.length} выв.)</span></span>
              <button onClick={() => deleteModule(m.id)} className="text-red-400"><Trash2 size={12} /></button>
            </div>
          ))}

          <div className="text-xs text-slate-500 uppercase mb-1 mt-3">Провода ({wires.length})</div>
          <div className="space-y-0.5">
            {wires.map((w) => (
              <button key={w.id} onClick={() => handleWireClick(w.id)} className="w-full text-left text-xs flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-800">
                <span className="w-3 h-3 rounded-full" style={{ background: displayColor(w.color) }} />
                <span className="text-slate-400 truncate">{pointMap[w.from]?.label || w.from} → {pointMap[w.to]?.label || w.to}</span>
                {w.verified && <Check size={11} className="text-green-400" />}
                {w.disabled && <span className="text-slate-600">(выкл)</span>}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500 uppercase mb-1 mt-3">Сброс / очистка</div>
          <div className="flex gap-2">
            <button onClick={resetWires} className="px-2 py-1 rounded text-xs bg-slate-800 text-amber-300 flex items-center gap-1"><RotateCcw size={12} />Сброс к распайке</button>
            <button onClick={clearWires} className="px-2 py-1 rounded text-xs bg-red-900/60 text-red-300 flex items-center gap-1"><Trash2 size={12} />Очистить всё</button>
          </div>
        </div>
      )}

      {/* panels: solder checklist / validation / probe */}
      {panel !== 'none' && (
        <div className="fixed right-3 top-28 z-40 w-[420px] max-h-[78vh] overflow-auto bg-slate-900 border border-slate-700 rounded-lg p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-amber-300">
              {panel === 'solder' ? 'Чек-лист пайки' : panel === 'check' ? 'Проверка схемы' : 'Мультиметр'}
            </span>
            <button onClick={() => setPanel('none')}><X size={15} className="text-slate-400" /></button>
          </div>

          {panel === 'solder' && (() => {
            const activeWires = wires.filter((w) => !w.disabled);
            const doneCount = activeWires.filter((w) => w.verified).length;
            return (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex-1 h-2 rounded bg-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${activeWires.length ? (doneCount / activeWires.length) * 100 : 0}%` }} />
                  </div>
                  <span className="text-xs text-emerald-400 font-semibold">{doneCount}/{activeWires.length}</span>
                </div>
                <div className="text-[10px] text-slate-500 mb-2">Паяй по порядку. Клик по строке подсветит провод на схеме. Галочка = пропаяно.</div>
                <div className="space-y-0.5">
                  {activeWires.map((w, i) => (
                    <div key={w.id} className={`flex items-start gap-2 px-1 py-1 rounded ${selWire === w.id ? 'bg-slate-800' : ''}`}>
                      <input type="checkbox" checked={!!w.verified} onChange={() => updateWire(w.id, { verified: !w.verified })} className="mt-0.5 accent-emerald-500" />
                      <button onClick={() => { setSelWire(w.id); setSelPoint(null); }} className="text-left flex-1 min-w-0">
                        <div className={`text-xs truncate ${w.verified ? 'line-through text-slate-500' : 'text-slate-300'}`}>
                          <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style={{ background: displayColor(w.color) }} />
                          {i + 1}. {pointName(w.from)} → {pointName(w.to)}
                        </div>
                        <div className="text-[10px] text-slate-600 truncate">{pointMap[w.from]?.full} → {pointMap[w.to]?.full}</div>
                      </button>
                    </div>
                  ))}
                </div>
                <button onClick={() => setWires((ws) => ws.map((w) => ({ ...w, verified: false })))}
                  className="mt-2 px-2 py-1 rounded text-xs bg-slate-800 text-slate-400 flex items-center gap-1"><RotateCcw size={11} />Снять все галочки</button>
              </>
            );
          })()}

          {panel === 'check' && (
            <>
              <div className="text-[10px] text-slate-500 uppercase tracking-wide mb-1">Что играет — все позиции{modules.some((m) => m.kind === 'pushpull' || m.kind === 'tonepp') ? ' и шток' : ''}</div>
              <div className="space-y-0.5 mb-3">
                {checks.truth.map((c, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    <span className={c.level === 'ok' ? 'text-green-400' : 'text-red-400'}>{c.level === 'ok' ? '✓' : '✗'}</span>
                    <span className={c.level === 'ok' ? 'text-slate-300' : 'text-red-300'}>{c.text}</span>
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wide mb-1">Проблемы ({checks.problems.length})</div>
              {checks.problems.length === 0 ? (
                <div className="text-xs text-green-400">✓ Массы на месте, горячие выходы подключены, отсечка имеет массу — можно паять</div>
              ) : (
                <div className="space-y-1.5">
                  {checks.problems.map((c, i) => (
                    <div key={i} className={`flex items-start gap-2 text-xs px-2 py-1.5 rounded ${c.level === 'fail' ? 'bg-red-950/60' : 'bg-amber-950/50'}`}>
                      <span className={c.level === 'fail' ? 'text-red-400' : 'text-amber-400'}>{c.level === 'fail' ? '✗' : '⚠'}</span>
                      <span className={c.level === 'fail' ? 'text-red-300' : 'text-amber-200'}>{c.text}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-[10px] text-slate-600 mt-3">Проверка живая: правишь схему — результат пересчитывается. Переключай позицию и шток в шапке — таблица «что играет» покажет каждый вариант.</div>
            </>
          )}

          {panel === 'probe' && (
            <>
              <div className="text-xs text-slate-300 mb-2">Кликни <b>две точки</b> на схеме — покажет, соединены ли они (с учётом позиции переключателя и штока).</div>
              <div className="space-y-1 mb-2 text-xs">
                <div>Щуп 1: <span className="text-cyan-300">{probeSel.a ? pointName(probeSel.a) : '—'}</span></div>
                <div>Щуп 2: <span className="text-cyan-300">{probeSel.b ? pointName(probeSel.b) : '—'}</span></div>
              </div>
              {probeRes !== null && (
                <div className={`px-3 py-2 rounded text-sm font-bold mb-2 ${probeRes ? 'bg-green-950 text-green-300' : 'bg-red-950 text-red-300'}`}>
                  {probeRes ? '✓ СОЕДИНЕНЫ' : '✗ НЕ СОЕДИНЕНЫ'} <span className="text-xs font-normal opacity-75">— точек в цепи: {probeNetIds.size}</span>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => setProbeSel({ a: null, b: null })} className="px-2 py-1 rounded text-xs bg-slate-800 text-slate-300 flex items-center gap-1"><RotateCcw size={11} />Сброс щупов</button>
                <span className="text-[10px] text-slate-500 self-center">подсвеченная цепь = голубой ореол</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* help: how to solder pickups and split */}
      {showHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowHelp(false)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-2xl w-full mx-4 max-h-[85vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-amber-300 font-bold mb-3">Как паять: датчики, отсечка, порядок</h3>

            <div className="text-xs text-amber-300 font-semibold uppercase tracking-wide mb-1">Распиновка датчиков этой схемы</div>
            <div className="space-y-2 mb-4">
              {pickups.map((p) => (
                <div key={p.id} className="bg-slate-800/50 rounded px-2 py-1.5">
                  <div className="text-xs text-slate-200 font-semibold mb-1">{p.name} <span className="text-slate-500 font-normal">({PICKUP_TYPES.find((t) => t.value === p.type)?.label})</span></div>
                  <div className="text-xs text-slate-400 pl-2 space-y-0.5">
                    {p.leads.map((l) => (
                      <div key={l.key}>
                        <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style={{ background: displayColor(l.color) }} />
                        <b className="text-slate-300">{l.label}</b> — {l.full} · {l.desc}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="text-xs text-amber-300 font-semibold uppercase tracking-wide mb-1">Отсечка катушки (coil-split) через push-pull</div>
            <ul className="text-xs text-slate-300 space-y-1 list-disc pl-5 mb-4">
              <li>Хамбакер — две катушки последовательно. Скрутка двух «средних» проводов (финиш кат. A + старт кат. B) — <b>точка отсечки</b>.</li>
              <li>Скрутка на массу → одна катушка замыкается на землю: звук тоньше, тише, звонче — это расщепление.</li>
              <li>DPDT на ручке тона: <b>общий = средний пин колонки</b> (ЛС/ПС). Утоплен шток → общий соединён с <b>нижним</b> пином (ЛН/ПН); вытянут → с <b>верхним</b> (ЛВ/ПВ).</li>
              <li>Чтобы отсечка работала: пин, куда паяется скрутка, должен в этом состоянии вести на <b>массу</b> — напрямую на корпус или через банк B переключателя (проверь кнопкой «Проверка»: «масса есть» в обоих состояниях штока).</li>
              <li>Вторую колонку DPDT используй для второго хамбакера или оставь свободной.</li>
            </ul>

            <div className="text-xs text-amber-300 font-semibold uppercase tracking-wide mb-1">Порядок пайки (меньше путаницы)</div>
            <ol className="text-xs text-slate-300 space-y-1 list-decimal pl-5 mb-4">
              <li>Сначала все <b>массы и экраны</b> — на корпус громкости (одна точка массы, «звезда»).</li>
              <li>Затем <b>сигнальные</b> провода датчиков → на переключатель (его банк A).</li>
              <li>Переключатель (общий банка A) → громкость → джек (Tip). Джек Sleeve — в общую массу.</li>
              <li>В конце <b>отсечка</b>: скрутки хамбакеров → банк B / DPDT, посадка на массу.</li>
              <li>Каждую пропайку отмечай галочкой в «Пайке»; до установки деки звони всё «Мультиметром»: Sleeve ↔ все корпуса = 0 Ом; Tip ↔ горячий каждого датчика в каждой позиции = короткое.</li>
            </ol>

            <button onClick={() => setShowHelp(false)} className="px-4 py-2 rounded bg-amber-500 text-black font-semibold text-sm">Понятно</button>
          </div>
        </div>
      )}

      {/* first-use tip */}
      {showTip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowTip(false)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-amber-300 font-bold mb-2">Как пользоваться</h3>
            <ul className="text-sm text-slate-300 space-y-1.5 list-disc pl-5">
              <li><b>Загрузить распайку</b> — выпадающий список слева (моя Cort, Fender, Gibson, Ibanez, EMG).</li>
              <li><b>Тип датчика</b> — меняйте под каждой позицией; провода подстроятся.</li>
              <li>Кликните по двум точкам — создастся провод. Клик по проводу — редактирование.</li>
              <li><b>+ Модуль</b> — добавить любой узел (переключатель, громкость, крона 9V…).</li>
              <li><b>Симуляция</b> — покажет какие датчики активны на каждой позиции.</li>
            </ul>
            <button onClick={() => setShowTip(false)} className="mt-4 px-4 py-2 rounded bg-amber-500 text-black font-semibold text-sm">Понятно</button>
          </div>
        </div>
      )}
    </div>
  );
}
