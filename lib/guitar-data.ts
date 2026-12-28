// Guitar wiring data model — 3-tier modular system
// TOP = pickups, MIDDLE = wires/paths, BOTTOM = commutation modules (switches, pots, jack, battery, preamp...)

export interface Point {
  id: string;
  x: number;
  y: number;
  label: string;
  color: string;
  moduleId: string; // owning pickup id or module id
  coil?: 'A' | 'B' | 'S';
  hot?: boolean;
  ground?: boolean;
  full?: string; // long title on hover
  desc?: string; // tooltip description
  row?: number; // физический ряд контактов на модуле (для построчной раскладки)
}

export interface Wire {
  id: string;
  from: string;
  to: string;
  color: string;
  verified?: boolean;
  disabled?: boolean;
}

// Switch matrix: position(1-based) -> list of lug-key groups that are connected together.
export type SwitchMatrix = Record<number, string[][]>;

export type PickupType = 'single' | 'rail' | 'humbucker' | 'hum2' | 'p90' | 'active';

export interface Lead {
  key: string;
  label: string;
  color: string;
  coil?: 'A' | 'B' | 'S';
  hot?: boolean;
  ground?: boolean; // масса/экран — участвует в проверке целостности земли
  full?: string;
  desc?: string;
}

export interface PickupInst {
  id: string;
  type: PickupType;
  name: string;
  leads: Lead[];
}

export type ModuleKind =
  | 'switch5'
  | 'switch3'
  | 'volume'
  | 'tone'
  | 'pushpull'
  | 'tonepp'
  | 'jack'
  | 'battery'
  | 'preamp'
  | 'generic';

export interface ModuleLugDef {
  key: string;
  label: string;
  color: string;
  ground?: boolean;
  full?: string;
  desc?: string;
  /** Физический ряд контактов на компоненте (0 — верхний, 1 — нижний, 2 — третий). Вид со стороны пайки. */
  row?: number;
  /** Физическая колонка (0 — левая, 1 — правая): для DPDT пины идут ВЕРТИКАЛЬНО колонками по бокам. */
  col?: number;
}

export interface ModuleInst {
  id: string;
  kind: ModuleKind;
  title: string;
  accent: string;
  lugs: ModuleLugDef[];
  switchMatrix?: SwitchMatrix;
  positions?: number; // number of switch positions
  spread?: boolean; // «распорка»: провода расходятся у точек и обходят карточку снаружи
  focus?: boolean;  // «акцент»: модуль и его провода в полной видимости, остальные — 50%
}

export interface Preset {
  id: string;
  name: string;
  guitar: string;
  pickups: PickupInst[];
  modules: ModuleInst[];
  wires: Wire[];
  notes: string;
}

export const WIRE_COLORS = [
  { name: 'красный', value: '#ef4444' },
  { name: 'белый', value: '#f5f5f5' },
  { name: 'фиолетовый (чёрный)', value: '#7c3aed' },
  { name: 'зелёный', value: '#22c55e' },
  { name: 'жёлтый', value: '#eab308' },
  { name: 'синий', value: '#3b82f6' },
  { name: 'экран', value: '#9ca3af' },
  { name: 'оранжевый', value: '#f97316' },
];

export const PICKUP_TYPES: { value: PickupType; label: string }[] = [
  { value: 'single', label: 'Сингл (1 катушка)' },
  { value: 'p90', label: 'P-90' },
  { value: 'rail', label: 'Рельсовый хамбакер' },
  { value: 'humbucker', label: 'Хамбакер (4 провода)' },
  { value: 'hum2', label: 'Хамбакер (2 провода)' },
  { value: 'active', label: 'Активный (EMG, 9V)' },
];

export function defaultLeads(type: PickupType): Lead[] {
  switch (type) {
    case 'single':
    case 'p90':
      return [
        { key: 'hot', label: 'Гор', color: '#f5f5f5', coil: 'A', hot: true, full: 'Горячий (сигнал)', desc: 'Горячий выход катушки — идёт на селектор' },
        { key: 'gnd', label: 'Масса', color: '#9ca3af', coil: 'S', ground: true, full: 'Масса / экран', desc: 'Общий провод катушки — на корпус (массу)' },
      ];
    case 'rail':
      return [
        { key: 'red', label: 'Кр', color: '#ef4444', coil: 'A', hot: true, full: 'Красный (старт кат. A)', desc: 'Горячий — сигнальный выход' },
        { key: 'white', label: 'Бел', color: '#f5f5f5', coil: 'A', full: 'Белый (финиш кат. A)', desc: 'Соединение катушек (для сплита)' },
        { key: 'shield', label: 'Экр', color: '#9ca3af', coil: 'S', ground: true, full: 'Экран (оплётка)', desc: 'Экран / масса' },
        { key: 'green', label: 'Зел', color: '#22c55e', coil: 'B', full: 'Зелёный (старт кат. B)', desc: 'Соединение катушек' },
        { key: 'black', label: 'Чёрн', color: '#4b5563', coil: 'B', full: 'Чёрный (финиш кат. B)', desc: 'На массу (серия) или общий' },
      ];
    case 'humbucker':
      return [
        { key: 'black', label: 'Чёрн', color: '#4b5563', coil: 'A', hot: true, full: 'Чёрный — горячий', desc: 'Горячий выход (старт кат. A)' },
        { key: 'white', label: 'Бел', color: '#f5f5f5', coil: 'A', full: 'Белый (финиш кат. A)', desc: 'Соединение катушек (сплит)' },
        { key: 'green', label: 'Зел', color: '#22c55e', coil: 'B', full: 'Зелёный (финиш кат. B)', desc: 'Соединение катушек' },
        { key: 'red', label: 'Кр', color: '#ef4444', coil: 'B', full: 'Красный (старт кат. B)', desc: 'Соединение катушек' },
        { key: 'bare', label: 'Оплётка', color: '#9ca3af', coil: 'S', ground: true, full: 'Оплётка (масса)', desc: 'Экран / масса' },
      ];
    case 'hum2':
      return [
        { key: 'hot', label: 'Гор', color: '#404040', coil: 'A', hot: true, full: 'Горячий (центр. жила)', desc: 'Горячий выход хамбакера' },
        { key: 'shield', label: 'Экр', color: '#9ca3af', coil: 'S', ground: true, full: 'Экран (оплётка)', desc: 'Экран / масса' },
      ];
    case 'active':
      return [
        { key: 'hot', label: 'Гор', color: '#f5f5f5', coil: 'A', hot: true, full: 'Горячий (выход)', desc: 'Выход предусилителя датчика' },
        { key: 'gnd', label: 'Масса', color: '#505050', coil: 'S', ground: true, full: 'Масса', desc: 'Общий' },
        { key: 'vplus', label: '+9V', color: '#ef4444', full: 'Питание +9V', desc: 'Питание от кроны' },
      ];
    default:
      return [];
  }
}

export function defaultPickupName(type: PickupType): string {
  switch (type) {
    case 'single': return 'Сингл';
    case 'p90': return 'P-90';
    case 'rail': return 'Рельсовый HB';
    case 'humbucker': return 'Хамбакер 4c';
    case 'hum2': return 'Хамбакер 2c';
    case 'active': return 'Активный';
    default: return 'Датчик';
  }
}

// ---- Module factories ----
export function volumeModule(id: string, title: string, extraBody = false): ModuleInst {
  const lugs: ModuleLugDef[] = [
    { key: '1', label: '1', color: '#9ca3af', full: 'Вывод 1 (вход/масса)', desc: 'Крайний вывод потенциометра' },
    { key: '2', label: '2', color: '#f59e0b', full: 'Вывод 2 (бегунок)', desc: 'Средний вывод — сигнал на выход' },
    { key: '3', label: '3', color: '#9ca3af', full: 'Вывод 3', desc: 'Крайний вывод' },
    { key: 'body', label: '⏚', color: '#6b7280', ground: true, full: 'Корпус (масса)', desc: 'Металлический корпус — общая масса' },
  ];
  if (extraBody) lugs.push({ key: 'body2', label: '⏚', color: '#6b7280', ground: true, full: 'Корпус (масса)', desc: 'Та же банка — точка пайки масс' });
  return { id, kind: 'volume', title, accent: '#3b82f6', lugs };
}

export function toneModule(id: string, title: string): ModuleInst {
  return {
    id, kind: 'tone', title, accent: '#8b5cf6',
    lugs: [
      { key: '1', label: '1', color: '#9ca3af', full: 'Вывод 1', desc: 'К конденсатору/массе' },
      { key: '2', label: '2', color: '#f59e0b', full: 'Вывод 2 (бегунок)', desc: 'Средний вывод' },
      { key: '3', label: '3', color: '#9ca3af', full: 'Вывод 3', desc: 'Вход сигнала' },
      { key: 'body', label: '⏚', color: '#6b7280', ground: true, full: 'Корпус (масса)', desc: 'Корпус тон-потенциометра' },
    ],
  };
}

export function jackModule(id = 'jack'): ModuleInst {
  return {
    id, kind: 'jack', title: 'ДЖЕК (выход)', accent: '#f97316',
    lugs: [
      { key: 'tip', label: 'Tip', color: '#f59e0b', full: 'Tip (сигнал)', desc: 'Горячий — сигнал на усилитель' },
      { key: 'sleeve', label: 'Slv', color: '#6b7280', ground: true, full: 'Sleeve (масса)', desc: 'Масса' },
    ],
  };
}

export function batteryModule(id = 'batt'): ModuleInst {
  return {
    id, kind: 'battery', title: 'КРОНА 9V (АКБ)', accent: '#10b981',
    lugs: [
      { key: 'pos', label: '+', color: '#ef4444', full: '+9V', desc: 'Плюс батареи — питание активных датчиков' },
      { key: 'neg', label: '−', color: '#6b7280', ground: true, full: 'Минус (масса)', desc: 'Минус — через кольцо стерео-джека' },
    ],
  };
}

export function pushpullModule(id = 'pp'): ModuleInst {
  return {
    id, kind: 'pushpull', title: 'PUSH-PULL (DPDT)', accent: '#8b5cf6',
    lugs: [
      // вид со стороны пайки: ДВЕ ВЕРТИКАЛЬНЫЕ КОЛОНКИ по 3 пина — левая (полюс L) и правая (полюс R),
      // общий каждой колонки — средний пин
      { key: 'lt', label: 'ЛВ', color: '#9ca3af', row: 0, col: 0, full: 'Левый верх', desc: 'Полюс L, верхний пин' },
      { key: 'lm', label: 'ЛС', color: '#9ca3af', row: 1, col: 0, full: 'Левый центр (общий)', desc: 'Полюс L — общий (средний пин)' },
      { key: 'lb', label: 'ЛН', color: '#9ca3af', row: 2, col: 0, full: 'Левый низ', desc: 'Полюс L, нижний пин' },
      { key: 'rt', label: 'ПВ', color: '#9ca3af', row: 0, col: 1, full: 'Правый верх', desc: 'Полюс R, верхний пин' },
      { key: 'rm', label: 'ПС', color: '#9ca3af', row: 1, col: 1, full: 'Правый центр (общий)', desc: 'Полюс R — общий (средний пин)' },
      { key: 'rb', label: 'ПН', color: '#9ca3af', row: 2, col: 1, full: 'Правый низ', desc: 'Полюс R, нижний пин' },
    ],
  };
}

// ТОН + PUSH-PULL — ОДИН физический модуль: потенциометр тона с DPDT-переключателем
// на его корпусе (вытянутая ручка = отсечка катушки). Вид со стороны пайки:
// сверху два ряда DPDT (полюс L и полюс R), снизу — выводы потенциометра + корпус.
export function toneppModule(id = 'tonepp', title = 'ТОН + PUSH-PULL'): ModuleInst {
  return {
    id, kind: 'tonepp', title, accent: '#8b5cf6',
    lugs: [
      // вид со стороны пайки: ДВЕ ВЕРТИКАЛЬНЫЕ КОЛОНКИ по 3 пина (левая/правая, общие в середине),
      // снизу отдельный ряд — выводы потенциометра тона
      { key: 'lt', label: 'ЛВ', color: '#9ca3af', row: 0, col: 0, full: 'DPDT: левый верх', desc: 'Полюс L, верхний пин' },
      { key: 'lm', label: 'ЛС', color: '#9ca3af', row: 1, col: 0, full: 'DPDT: левый центр (общий)', desc: 'Полюс L — общий (средний пин)' },
      { key: 'lb', label: 'ЛН', color: '#9ca3af', row: 2, col: 0, full: 'DPDT: левый низ', desc: 'Полюс L, нижний пин' },
      { key: 'rt', label: 'ПВ', color: '#9ca3af', row: 0, col: 1, full: 'DPDT: правый верх', desc: 'Полюс R, верхний пин' },
      { key: 'rm', label: 'ПС', color: '#9ca3af', row: 1, col: 1, full: 'DPDT: правый центр (общий)', desc: 'Полюс R — общий (средний пин)' },
      { key: 'rb', label: 'ПН', color: '#9ca3af', row: 2, col: 1, full: 'DPDT: правый низ', desc: 'Полюс R, нижний пин' },
      { key: '1', label: '1', color: '#9ca3af', row: 3, full: 'Тон: вывод 1', desc: 'К конденсатору/массе' },
      { key: '2', label: '2', color: '#f59e0b', row: 3, full: 'Тон: вывод 2 (бегунок)', desc: 'Средний вывод потенциометра' },
      { key: '3', label: '3', color: '#9ca3af', row: 3, full: 'Тон: вывод 3 (вход сигнала)', desc: 'Вход сигнала от селектора/громкости' },
      { key: 'body', label: '⏚', color: '#6b7280', row: 3, ground: true, full: 'Тон: корпус (масса)', desc: 'Металлический корпус потенциометра — общая масса' },
    ],
  };
}

// РЕАЛЬНЫЙ импортный 8-лепестковый 5-поз. переключатель (как на Cort G260):
// две банки по 4 контакта. Банка A: лепестки 1,2,3 = входы датчиков, 4 = общий A (→ громкость).
// Банка B: 5 = общий B, 6,7,8 = вторая секция (тон/отсечка). Схема 1-2-3-C / C-1-2-3.
// Нож замыкает общий со ступенями, позиции 2 и 4 замыкают по два соседних (комбинации).
export const DEFAULT_SWITCH_MATRIX: SwitchMatrix = {
  1: [['4', '1'], ['5', '6']],
  2: [['4', '1'], ['4', '2'], ['5', '6'], ['5', '7']],
  3: [['4', '2'], ['5', '7']],
  4: [['4', '2'], ['4', '3'], ['5', '7'], ['5', '8']],
  5: [['4', '3'], ['5', '8']],
};

export function switch5Mya(id = 'sw'): ModuleInst {
  return {
    id, kind: 'switch5', title: '5-ПОЗ ПЕРЕКЛЮЧАТЕЛЬ', accent: '#f59e0b', positions: 5,
    switchMatrix: DEFAULT_SWITCH_MATRIX,
    lugs: [
      { key: '1', label: 'A1', color: '#f59e0b', row: 0, full: 'A1 — вход датчика (поз. 1)', desc: 'Банка A, вход от датчика' },
      { key: '2', label: 'A2', color: '#f59e0b', row: 0, full: 'A2 — вход датчика (поз. 3)', desc: 'Банка A, вход от датчика' },
      { key: '3', label: 'A3', color: '#f59e0b', row: 0, full: 'A3 — вход датчика (поз. 5)', desc: 'Банка A, вход от датчика' },
      { key: '4', label: 'A⎓', color: '#f59e0b', row: 0, full: 'Общий банки A → громкость', desc: 'Выход: сюда приходит выбранный датчик' },
      { key: '5', label: 'B⎓', color: '#f59e0b', row: 1, full: 'Общий банки B (вторая секция)', desc: 'Второй общий; обычно джампер на A⎓' },
      { key: '6', label: 'B1', color: '#f59e0b', row: 1, full: 'B1 — вторая секция', desc: 'Банка B: тон/отсечка по позициям' },
      { key: '7', label: 'B2', color: '#f59e0b', row: 1, full: 'B2 — вторая секция', desc: 'Банка B: тон/отсечка по позициям' },
      { key: '8', label: 'B3', color: '#f59e0b', row: 1, full: 'B3 — вторая секция', desc: 'Банка B: тон/отсечка по позициям' },
    ],
  };
}

// Classic Fender 5-way (Oak/CRL style): common + 3 stage lugs
export function switch5Strat(id = 'sw'): ModuleInst {
  return {
    id, kind: 'switch5', title: '5-ПОЗ (Fender)', accent: '#f59e0b', positions: 5,
    switchMatrix: {
      1: [['o', '3']],
      2: [['o', '3'], ['o', '2']],
      3: [['o', '2']],
      4: [['o', '2'], ['o', '1']],
      5: [['o', '1']],
    },
    lugs: [
      { key: 'o', label: 'Common', color: '#f59e0b', full: 'Общий (выход)', desc: 'Общий вывод → громкость' },
      { key: '1', label: 'Neck', color: '#22c55e', full: 'Нек', desc: 'Вход от нек-датчика' },
      { key: '2', label: 'Mid', color: '#eab308', full: 'Мидл', desc: 'Вход от мидл-датчика' },
      { key: '3', label: 'Brdg', color: '#ef4444', full: 'Бридж', desc: 'Вход от бридж-датчика' },
    ],
  };
}

// 3-way toggle (Les Paul / Gibson)
export function switch3(id = 'sw'): ModuleInst {
  return {
    id, kind: 'switch3', title: '3-ПОЗ ТУМБЛЕР', accent: '#f59e0b', positions: 3,
    switchMatrix: {
      1: [['n', 'o']],
      2: [['n', 'o'], ['o', 'b']],
      3: [['o', 'b']],
    },
    lugs: [
      { key: 'n', label: 'Neck', color: '#22c55e', full: 'Нек', desc: 'Вход от нек-датчика' },
      { key: 'o', label: 'Out', color: '#f59e0b', full: 'Выход', desc: 'Общий выход → громкость/джек' },
      { key: 'b', label: 'Brdg', color: '#ef4444', full: 'Бридж', desc: 'Вход от бридж-датчика' },
      { key: 'g', label: '⏚', color: '#6b7280', ground: true, full: 'Корпус (масса)', desc: 'Рамка переключателя' },
    ],
  };
}

// ---- PRESETS ----
function pk(id: string, type: PickupType, name: string, leads?: Lead[]): PickupInst {
  return { id, type, name, leads: leads ?? defaultLeads(type) };
}

export const INITIAL_NOTES =
  'Моя сборка Cort G260: нек — рельсовый ARB, мидл — сингл SC101M, бридж — хамбакер ARB. Распайка сверена по видео щитка: порты свитча 1–8 разобраны, массы на громкости, отсечка через push-pull. Непропаянное (бридж на п1, тон/джек) помечено без ✓.';

// Распайка по видео VID20261109001514.mp4 (пользователь показывает порты 1–8 своего
// импортного свитча; его нумерация зеркальна банке A приложения: его п3=A1, п2=A2, п1=A3,
// п4=A⎓; банк B: его п5=B⎓ (скрутка нек), п6=B1 (отсечка), п7=B2 (корпус), п8=B3 пусто).
export const INITIAL_WIRES: Wire[] = [
  // Банка A — сигнальная (его порты 3,2,4)
  { id: 'w1', from: 'neck-red', to: 'sw-1', color: '#ef4444', verified: true },    // п3: красный от некка
  { id: 'w2', from: 'mid-white', to: 'sw-2', color: '#f5f5f5', verified: true },   // п2: белый от среднего
  { id: 'w3', from: 'sw-4', to: 'vol-3', color: '#f59e0b', verified: true },       // п4: общий → 1-й порт громкости
  // Банка B — его порты 5,6,7
  { id: 'w4', from: 'neck-white', to: 'sw-5', color: '#f5f5f5', verified: true },  // п5: скрутка бел+зел от некка
  { id: 'w5', from: 'neck-green', to: 'sw-5', color: '#22c55e', verified: true },  // п5: скрутка (один лепесток)
  { id: 'w6', from: 'sw-6', to: 'tone-lm', color: '#a78bfa', verified: true },     // п6: на отсечку (средний DPDT)
  { id: 'w7', from: 'sw-7', to: 'vol-body', color: '#9ca3af', verified: true },    // п7: на корпус громкости
  // Массы датчиков (на «большую плюху»)
  { id: 'w8', from: 'neck-black', to: 'vol-body', color: '#4b5563', verified: true },
  { id: 'w9', from: 'neck-shield', to: 'vol-body2', color: '#9ca3af', verified: true },
  { id: 'w10', from: 'mid-shield', to: 'vol-body2', color: '#9ca3af', verified: true },
  // DPDT (полюс L): нижний на массу — проверено ранее
  { id: 'w11', from: 'tone-lb', to: 'vol-body', color: '#9ca3af', verified: true },
  // Бридж-хамбакер: п1 сейчас ПУСТОЙ (красный сняли), белый+зелёный — на отсечку DPDT
  { id: 'w12', from: 'bridge-red', to: 'sw-3', color: '#ef4444' },                 // п1: вернуть сигнальный красный
  { id: 'w13', from: 'bridge-white', to: 'tone-lt', color: '#f5f5f5' },            // белый — на отсечку (ЛВ)
  { id: 'w14', from: 'bridge-green', to: 'tone-lt', color: '#22c55e' },            // зелёный — туда же (скрутка катушек)
  { id: 'w15', from: 'bridge-black', to: 'vol-body', color: '#4b5563' },           // чёрный — на массу
  { id: 'w16', from: 'bridge-shield', to: 'vol-body2', color: '#9ca3af', verified: true }, // корпус на корпус
  // Дорисовано по стандартной схеме (в видео не показано):
  { id: 'w17', from: 'tone-3', to: 'vol-3', color: '#f59e0b' },                    // вход тона с горячей линии
  { id: 'w18', from: 'tone-1', to: 'tone-body', color: '#9ca3af' },                // конденсатор тона на корпус
  { id: 'w19', from: 'tone-body', to: 'vol-body', color: '#6b7280' },              // корпус тона на массу
  { id: 'w20', from: 'vol-1', to: 'vol-body', color: '#9ca3af' },                  // второй вывод громкости на массу
  { id: 'w21', from: 'vol-2', to: 'jack-tip', color: '#f59e0b' },                  // бегунок громкости → джек
  { id: 'w22', from: 'vol-body', to: 'jack-sleeve', color: '#6b7280' },            // масса → джек
];

// custom bridge humbucker uses the user's own lead keys to match INITIAL_WIRES
const customBridgeLeads: Lead[] = [
  { key: 'white', label: 'Бел', color: '#f5f5f5', coil: 'A', full: 'Белый', desc: 'Соединение катушек' },
  { key: 'black', label: 'Чёрн', color: '#4b5563', coil: 'A', full: 'Чёрный', desc: 'Общий' },
  { key: 'shield', label: 'Экр', color: '#9ca3af', coil: 'S', ground: true, full: 'Экран', desc: 'Экран / масса' },
  { key: 'green', label: 'Зел', color: '#22c55e', coil: 'B', full: 'Зелёный', desc: 'Соединение катушек' },
  { key: 'red', label: 'Кр', color: '#ef4444', coil: 'B', hot: true, full: 'Красный — горячий', desc: 'Сигнальный выход' },
];

function chain(pickHots: { pu: string; sw: string }[], swOut: string, modIn: string): Wire[] {
  return [];
}

export const PRESETS: Preset[] = [
  {
    id: 'custom',
    name: 'Моя (Cort G260, кастом)',
    guitar: 'Cort G260-3TS (моя сборка)',
    pickups: [
      pk('neck', 'rail', 'ARB Rail Extrem Blues'),
      pk('mid', 'single', 'SC101M', [
        { key: 'white', label: 'Бел', color: '#f5f5f5', coil: 'A', hot: true, full: 'Белый — горячий', desc: 'Сигнальный выход' },
        { key: 'shield', label: 'Экр', color: '#9ca3af', coil: 'S', ground: true, full: 'Экран (масса)', desc: 'Экран / масса' },
      ]),
      pk('bridge', 'humbucker', 'ARB Blues Backer Br', customBridgeLeads),
    ],
    modules: [
      switch5Mya('sw'),
      toneppModule('tone', 'ТОН + PUSH-PULL'),
      volumeModule('vol', 'ГРОМКОСТЬ', true),
      jackModule('jack'),
    ],
    wires: INITIAL_WIRES,
    notes: 'Распайка по видео щитка (вид со стороны пайки). Свитч (его порты 1–8): п3=красный некка, п2=белый среднего, п4=общий→1-й порт громкости; п5=скрутка бел+зел некка, п6=на отсечку (DPDT), п7=на корпус громкости, п8=пусто, п1=пусто (тут был красный бриджа — вернуть). Массы нек/мид/бридж-экран на громкость. ВЫТЯНУТ шток: DPDT соединяет п6 с ЛВ (бел/зел бриджа), нек работает полным рельсом; УТОПЛЕН: п6 на массу через ЛН — нек в поз.1 расщеплён. Позиции 2–3: скрутка нека на массу через п7.',
  },
  {
    id: 'cort-ssh',
    name: 'Cort G260 (завод, SSH)',
    guitar: 'Cort G260 — сингл / сингл / хамбакер, 5-поз + отсечка',
    pickups: [
      pk('neck', 'single', 'Neck Single'),
      pk('mid', 'single', 'Middle Single'),
      pk('bridge', 'humbucker', 'Bridge HB'),
    ],
    modules: [
      switch5Mya('sw'),
      volumeModule('vol', 'ГРОМКОСТЬ'),
      toneppModule('tone', 'ТОН + PUSH-PULL'),
      jackModule('jack'),
    ],
    wires: [
      { id: 'c1', from: 'neck-hot', to: 'sw-1', color: '#22c55e' },
      { id: 'c2', from: 'mid-hot', to: 'sw-2', color: '#eab308' },
      { id: 'c3', from: 'bridge-black', to: 'sw-3', color: '#4b5563' },
      { id: 'c4', from: 'sw-4', to: 'vol-3', color: '#f59e0b' },
      { id: 'c5', from: 'vol-2', to: 'jack-tip', color: '#f59e0b' },
      { id: 'c6', from: 'tone-3', to: 'vol-3', color: '#9ca3af' },
      { id: 'c7', from: 'tone-1', to: 'tone-body', color: '#9ca3af' },
      { id: 'c8', from: 'bridge-white', to: 'tone-lt', color: '#f5f5f5' },
      { id: 'c9', from: 'bridge-red', to: 'tone-lt', color: '#ef4444' },
      { id: 'c10', from: 'tone-lm', to: 'vol-body', color: '#9ca3af' },
      { id: 'c11', from: 'bridge-green', to: 'vol-body', color: '#22c55e' },
      { id: 'c12', from: 'bridge-bare', to: 'vol-body', color: '#9ca3af' },
      { id: 'c13', from: 'neck-gnd', to: 'vol-body', color: '#9ca3af' },
      { id: 'c14', from: 'mid-gnd', to: 'vol-body', color: '#9ca3af' },
      { id: 'c15', from: 'vol-1', to: 'vol-body', color: '#9ca3af' },
      { id: 'c16', from: 'vol-body', to: 'jack-sleeve', color: '#6b7280' },
    ],
    notes: 'Заводская Cort G260 (SSH): нек/мидл — синглы, бридж — хамбакер. Реальный 8-лепестковый импортный 5-поз переключатель (банка A: 1=нек, 2=мидл, 3=бридж, 4=общий→громкость). Поз.1=нек, 3=мидл, 5=бридж, 2 и 4 — промежуточные (два датчика). Общая громкость; тон и отсечка — одна ручка (push-pull потенциометр): вытянута — отсечка катушки бриджа, утоплена — полный хамбакер.',
  },
  {
    id: 'strat',
    name: 'Fender Stratocaster (SSS)',
    guitar: 'Fender Stratocaster — 3 сингла, 5-поз',
    pickups: [
      pk('neck', 'single', 'Neck Single'),
      pk('mid', 'single', 'Middle Single'),
      pk('bridge', 'single', 'Bridge Single'),
    ],
    modules: [
      switch5Mya('sw'),
      volumeModule('vol', 'ГРОМКОСТЬ'),
      toneModule('tone1', 'ТОН (нек)'),
      toneModule('tone2', 'ТОН (мидл)'),
      jackModule('jack'),
    ],
    wires: [
      { id: 's1', from: 'neck-hot', to: 'sw-1', color: '#22c55e' },
      { id: 's2', from: 'mid-hot', to: 'sw-2', color: '#eab308' },
      { id: 's3', from: 'bridge-hot', to: 'sw-3', color: '#ef4444' },
      { id: 's4', from: 'sw-4', to: 'vol-3', color: '#f59e0b' },
      { id: 's5', from: 'vol-2', to: 'jack-tip', color: '#f59e0b' },
      { id: 's6', from: 'tone1-3', to: 'vol-3', color: '#9ca3af' },
      { id: 's7', from: 'tone2-3', to: 'vol-3', color: '#9ca3af' },
      { id: 's8', from: 'neck-gnd', to: 'vol-body', color: '#9ca3af' },
      { id: 's9', from: 'mid-gnd', to: 'vol-body', color: '#9ca3af' },
      { id: 's10', from: 'bridge-gnd', to: 'vol-body', color: '#9ca3af' },
      { id: 's11', from: 'vol-body', to: 'jack-sleeve', color: '#6b7280' },
      { id: 's12', from: 'vol-1', to: 'vol-body', color: '#9ca3af' },
    ],
    notes: 'Классический Fender Stratocaster: 3 сингла, 5-позиционный переключатель, громкость + 2 тона.',
  },
  {
    id: 'lp',
    name: 'Gibson Les Paul',
    guitar: 'Gibson Les Paul — 2 хамбакера, 3-поз',
    pickups: [
      pk('neck', 'hum2', 'Neck Humbucker'),
      pk('bridge', 'hum2', 'Bridge Humbucker'),
    ],
    modules: [
      switch3('sw'),
      volumeModule('volN', 'ГРОМКОСТЬ (нек)'),
      toneModule('toneN', 'ТОН (нек)'),
      volumeModule('volB', 'ГРОМКОСТЬ (бридж)'),
      toneModule('toneB', 'ТОН (бридж)'),
      jackModule('jack'),
    ],
    wires: [
      { id: 'l1', from: 'neck-hot', to: 'volN-3', color: '#404040' },
      { id: 'l2', from: 'volN-2', to: 'sw-n', color: '#f59e0b' },
      { id: 'l3', from: 'bridge-hot', to: 'volB-3', color: '#404040' },
      { id: 'l4', from: 'volB-2', to: 'sw-b', color: '#f59e0b' },
      { id: 'l5', from: 'sw-o', to: 'jack-tip', color: '#f59e0b' },
      { id: 'l6', from: 'toneN-3', to: 'volN-3', color: '#9ca3af' },
      { id: 'l7', from: 'toneB-3', to: 'volB-3', color: '#9ca3af' },
      { id: 'l8', from: 'neck-shield', to: 'volN-body', color: '#9ca3af' },
      { id: 'l9', from: 'bridge-shield', to: 'volB-body', color: '#9ca3af' },
      { id: 'l10', from: 'volN-body', to: 'volB-body', color: '#6b7280' },
      { id: 'l11', from: 'volB-body', to: 'jack-sleeve', color: '#6b7280' },
      { id: 'l12', from: 'sw-g', to: 'volB-body', color: '#6b7280' },
    ],
    notes: 'Gibson Les Paul: 2 хамбакера, 3-позиционный тумблер, по громкости и тону на каждый датчик.',
  },
  {
    id: 'rg',
    name: 'Ibanez RG (HSH)',
    guitar: 'Ibanez RG — хамбакер / сингл / хамбакер, 5-поз',
    pickups: [
      pk('neck', 'humbucker', 'Neck HB'),
      pk('mid', 'single', 'Middle Single'),
      pk('bridge', 'humbucker', 'Bridge HB'),
    ],
    modules: [
      switch5Mya('sw'),
      volumeModule('vol', 'ГРОМКОСТЬ'),
      toneModule('tone', 'ТОН'),
      jackModule('jack'),
    ],
    wires: [
      { id: 'r1', from: 'neck-black', to: 'sw-1', color: '#4b5563' },
      { id: 'r2', from: 'mid-hot', to: 'sw-2', color: '#eab308' },
      { id: 'r3', from: 'bridge-black', to: 'sw-3', color: '#4b5563' },
      { id: 'r4', from: 'sw-4', to: 'vol-3', color: '#f59e0b' },
      { id: 'r5', from: 'vol-2', to: 'jack-tip', color: '#f59e0b' },
      { id: 'r6', from: 'tone-3', to: 'vol-3', color: '#9ca3af' },
      { id: 'r7', from: 'neck-bare', to: 'vol-body', color: '#9ca3af' },
      { id: 'r8', from: 'mid-gnd', to: 'vol-body', color: '#9ca3af' },
      { id: 'r9', from: 'bridge-bare', to: 'vol-body', color: '#9ca3af' },
      { id: 'r10', from: 'vol-body', to: 'jack-sleeve', color: '#6b7280' },
    ],
    notes: 'Ibanez RG (HSH): хамбакер–сингл–хамбакер, 5-поз переключатель, громкость + тон.',
  },
  {
    id: 'emg',
    name: 'Актив EMG 81/85 (9V)',
    guitar: 'Активная электроника EMG — 2 хамбакера + крона 9V',
    pickups: [
      pk('neck', 'active', 'EMG 85 (нек)'),
      pk('bridge', 'active', 'EMG 81 (бридж)'),
    ],
    modules: [
      switch3('sw'),
      volumeModule('vol', 'ГРОМКОСТЬ (актив)'),
      toneModule('tone', 'ТОН (актив)'),
      batteryModule('batt'),
      jackModule('jack'),
    ],
    wires: [
      { id: 'e1', from: 'neck-hot', to: 'sw-n', color: '#f5f5f5' },
      { id: 'e2', from: 'bridge-hot', to: 'sw-b', color: '#f5f5f5' },
      { id: 'e3', from: 'sw-o', to: 'vol-3', color: '#f59e0b' },
      { id: 'e4', from: 'vol-2', to: 'jack-tip', color: '#f59e0b' },
      { id: 'e5', from: 'tone-3', to: 'vol-3', color: '#9ca3af' },
      { id: 'e6', from: 'neck-vplus', to: 'batt-pos', color: '#ef4444' },
      { id: 'e7', from: 'bridge-vplus', to: 'batt-pos', color: '#ef4444' },
      { id: 'e8', from: 'neck-gnd', to: 'vol-body', color: '#505050' },
      { id: 'e9', from: 'bridge-gnd', to: 'vol-body', color: '#505050' },
      { id: 'e10', from: 'vol-body', to: 'jack-sleeve', color: '#6b7280' },
      { id: 'e11', from: 'batt-neg', to: 'jack-sleeve', color: '#6b7280' },
    ],
    notes: 'Активная схема EMG: питание +9V от кроны, минус батареи замыкается через кольцо стерео-джека (отключает питание когда кабель вынут).',
  },
];

// ---- Layout engine ----
export interface Layout {
  points: Point[];
  puLayout: { pickup: PickupInst; cx: number }[];
  modLayout: { module: ModuleInst; cardX: number; cardW: number }[];
  width: number;
}

const CARD_Y = 378;
const CARD_H = 230;
const LUG_Y = 420;
const ROW_SP = 26;
const LUG_SP = 30;
const COL_SP = 100; // ширина между вертикальными колонками DPDT (левые/правые пины)
const GAP = 28;
const START_X = 44;
const PU_Y = 190;
const LEAD_SP = 38;

// contacts — вид со стороны пайки (щиток перевёрнут): контакты каждого модуля
// раскладываются по физическим рядам (lug.row), внутри ряда — слева направо.
// mirror=true переворачивает порядок внутри каждого ряда (вид спереди).
export function layoutPreset(pickups: PickupInst[], modules: ModuleInst[], mirror = false): Layout {
  const points: Point[] = [];
  const modLayout: { module: ModuleInst; cardX: number; cardW: number }[] = [];
  let cursor = START_X;
  for (const m of modules) {
    // группируем контакты по физическим рядам
    const rows = new Map<number, ModuleLugDef[]>();
    for (const lug of m.lugs) {
      const r = lug.row ?? 0;
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r)!.push(lug);
    }
    const rowKeys = [...rows.keys()].sort((a, b) => a - b);
    const maxLen = Math.max(1, ...rowKeys.map((r) => rows.get(r)!.length));
    // колонки (DPDT: 3 левых пина / 3 правых, общие в середине) — ширина карты по колонкам
    const colKeys = [...new Set(m.lugs.filter((l) => l.col !== undefined).map((l) => l.col!))].sort((a, b) => a - b);
    const nCols = colKeys.length;
    const cardW = Math.max(150, maxLen * LUG_SP + 46, nCols ? nCols * COL_SP + 46 : 0);
    modLayout.push({ module: m, cardX: cursor, cardW });
    for (const r of rowKeys) {
      const lugs = mirror ? [...rows.get(r)!].reverse() : rows.get(r)!;
      const colLugs = lugs.filter((l) => l.col !== undefined);
      const rowLugs = lugs.filter((l) => l.col === undefined);
      // вертикальные колонки: x по col, y по row (mirror меняет колонки местами)
      colLugs.forEach((lug) => {
        const off = (lug.col! - (nCols - 1) / 2) * COL_SP * (mirror ? -1 : 1);
        points.push({
          id: `${m.id}-${lug.key}`,
          x: cursor + cardW / 2 + off,
          y: LUG_Y + r * ROW_SP,
          label: lug.label,
          color: lug.color,
          moduleId: m.id,
          ground: lug.ground,
          full: lug.full,
          desc: lug.desc,
          row: r,
        });
      });
      // обычный горизонтальный ряд
      const lugsWidth = (rowLugs.length - 1) * LUG_SP;
      const lugStart = cursor + cardW / 2 - lugsWidth / 2;
      rowLugs.forEach((lug, i) => {
        points.push({
          id: `${m.id}-${lug.key}`,
          x: lugStart + i * LUG_SP,
          y: LUG_Y + r * ROW_SP,
          label: lug.label,
          color: lug.color,
          moduleId: m.id,
          ground: lug.ground,
          full: lug.full,
          desc: lug.desc,
          row: r,
        });
      });
    }
    cursor += cardW + GAP;
  }
  const width = Math.max(1400, cursor + 24);

  // distribute pickups across the usable width
  const puLayout: { pickup: PickupInst; cx: number }[] = [];
  const left = 190;
  const right = width - 190;
  const span = right - left;
  pickups.forEach((p, i) => {
    const cx = pickups.length === 1 ? width / 2 : left + (span * i) / (pickups.length - 1);
    puLayout.push({ pickup: p, cx });
    const coilDX = p.type === 'humbucker' || p.type === 'active' ? 26 : p.type === 'rail' ? 12 : 0;
    const n = p.leads.length;
    const leadsWidth = (n - 1) * LEAD_SP;
    const leadStart = cx - leadsWidth / 2;
    p.leads.forEach((lead, j) => {
      points.push({
        id: `${p.id}-${lead.key}`,
        x: leadStart + j * LEAD_SP,
        y: PU_Y,
        label: lead.label,
        color: lead.color,
        moduleId: p.id,
        coil: lead.coil,
        hot: lead.hot,
        ground: lead.ground,
        full: lead.full,
        desc: lead.desc,
      });
    });
  });

  return { points, puLayout, modLayout, width };
}

export function buildPointMap(points: Point[]): Record<string, Point> {
  const map: Record<string, Point> = {};
  for (const p of points) map[p.id] = p;
  return map;
}

// Orthogonal routing through the middle channel band.
export function orthoPath(x1: number, y1: number, x2: number, y2: number, laneY: number): string {
  return `M ${x1} ${y1} L ${x1} ${laneY} L ${x2} ${laneY} L ${x2} ${y2}`;
}

export function wirePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.abs(x2 - x1);
  const c = Math.max(40, dx / 2);
  return `M ${x1} ${y1} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`;
}

// ---- Electrical simulation (generic over modules) ----
class UF {
  parent: Record<string, string> = {};
  find(a: string): string {
    if (this.parent[a] === undefined) this.parent[a] = a;
    while (this.parent[a] !== a) {
      this.parent[a] = this.parent[this.parent[a]];
      a = this.parent[a];
    }
    return a;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[ra] = rb;
  }
}

function applyClosures(uf: UF, switchPos: number, pullUp: boolean, modules: ModuleInst[]) {
  for (const m of modules) {
    // Volume pot passes signal from its input lug (3) through the wiper (2):
    // the resistive track always connects them, so the signal reaches the output.
    if (m.kind === 'volume') {
      uf.union(`${m.id}-2`, `${m.id}-3`);
      // body2 — вторая паяльная точка на той же банке: физически один корпус
      if (m.lugs.some((l) => l.key === 'body2')) {
        uf.union(`${m.id}-body`, `${m.id}-body2`);
      }
    }
    if ((m.kind === 'switch5' || m.kind === 'switch3') && m.switchMatrix) {
      const groups = m.switchMatrix[switchPos] || [];
      for (const grp of groups) {
        for (let i = 1; i < grp.length; i++) {
          uf.union(`${m.id}-${grp[0]}`, `${m.id}-${grp[i]}`);
        }
      }
    }
    if (m.kind === 'pushpull' && pullUp) {
      uf.union(`${m.id}-lt`, `${m.id}-lm`);
      uf.union(`${m.id}-rt`, `${m.id}-rm`);
    }
    if (m.kind === 'pushpull' && !pullUp) {
      uf.union(`${m.id}-lb`, `${m.id}-lm`);
      uf.union(`${m.id}-rb`, `${m.id}-rm`);
    }
    // совмещённый модуль ТОН + PUSH-PULL: DPDT-переключатель на потенциометре тона
    if (m.kind === 'tonepp' && pullUp) {
      uf.union(`${m.id}-lt`, `${m.id}-lm`);
      uf.union(`${m.id}-rt`, `${m.id}-rm`);
    }
    if (m.kind === 'tonepp' && !pullUp) {
      uf.union(`${m.id}-lb`, `${m.id}-lm`);
      uf.union(`${m.id}-rb`, `${m.id}-rm`);
    }
  }
}

export function computeNets(
  wires: Wire[],
  switchPos: number,
  pullUp: boolean,
  modules: ModuleInst[],
): Record<string, string[]> {
  // For each wire, find the set of distinct colors in its connected net (for short detection).
  const uf = new UF();
  for (const w of wires) {
    if (w.disabled) continue;
    uf.union(w.from, w.to);
  }
  applyClosures(uf, switchPos, pullUp, modules);

  const netColors: Record<string, Set<string>> = {};
  for (const w of wires) {
    if (w.disabled) continue;
    const root = uf.find(w.from);
    if (!netColors[root]) netColors[root] = new Set();
    netColors[root].add(w.color);
  }
  const result: Record<string, string[]> = {};
  for (const w of wires) {
    if (w.disabled) continue;
    const root = uf.find(w.from);
    result[w.id] = Array.from(netColors[root]).sort();
  }
  return result;
}

export function traceSignal(
  wires: Wire[],
  switchPos: number,
  pullUp: boolean,
  modules: ModuleInst[],
  pickups: PickupInst[],
): { active: string[]; reachable: Set<string> } {
  const jack = modules.find((m) => m.kind === 'jack');
  const uf = new UF();
  for (const w of wires) {
    if (w.disabled) continue;
    uf.union(w.from, w.to);
  }
  applyClosures(uf, switchPos, pullUp, modules);

  const reachable = new Set<string>();
  if (jack) {
    const target = uf.find(`${jack.id}-tip`);
    // collect all node ids seen
    const allIds = new Set<string>();
    for (const w of wires) {
      if (w.disabled) continue;
      allIds.add(w.from);
      allIds.add(w.to);
    }
    for (const id of allIds) {
      if (uf.find(id) === target) reachable.add(id);
    }
  }

  const active: string[] = [];
  for (const p of pickups) {
    const hot = p.leads.find((l) => l.hot);
    if (hot && reachable.has(`${p.id}-${hot.key}`)) active.push(p.id);
  }
  return { active, reachable };
}

// ---- Проверка схемы ДО пайки: что играет, висящие массы, отсечка ----

export interface CheckItem {
  level: 'ok' | 'warn' | 'fail';
  text: string;
}

function describePoint(pickups: PickupInst[], modules: ModuleInst[], pid: string): string {
  const i = pid.lastIndexOf('-');
  if (i <= 0) return pid;
  const mid = pid.slice(0, i), key = pid.slice(i + 1);
  const pu = pickups.find((p) => p.id === mid);
  if (pu) {
    const lead = pu.leads.find((l) => l.key === key);
    return `${pu.name}: ${lead ? (lead.full || lead.label) : key}`;
  }
  const m = modules.find((mm) => mm.id === mid);
  if (m) {
    const lug = m.lugs.find((l) => l.key === key);
    return `${m.title}: ${lug ? lug.label + (lug.full ? ' — ' + lug.full : '') : key}`;
  }
  return pid;
}

// Подключены ли две точки цепью (с учётом замыканий переключателей и push-pull)?
export function areConnected(
  wires: Wire[],
  switchPos: number,
  pullUp: boolean,
  modules: ModuleInst[],
  a: string,
  b: string,
): boolean {
  const uf = new UF();
  for (const w of wires) {
    if (w.disabled) continue;
    uf.union(w.from, w.to);
  }
  applyClosures(uf, switchPos, pullUp, modules);
  return uf.find(a) === uf.find(b);
}

// Корневой узел цепи для подсветки мультиметром (тот же UF, что и areConnected)
export function circuitRoot(wires: Wire[], switchPos: number, pullUp: boolean, modules: ModuleInst[], a: string): string {
  const uf = new UF();
  for (const w of wires) {
    if (w.disabled) continue;
    uf.union(w.from, w.to);
  }
  applyClosures(uf, switchPos, pullUp, modules);
  return uf.find(a);
}

export function validateWiring(
  wires: Wire[],
  switchPos: number,
  pullUp: boolean,
  modules: ModuleInst[],
  pickups: PickupInst[],
): { truth: CheckItem[]; problems: CheckItem[] } {
  const truth: CheckItem[] = [];
  const problems: CheckItem[] = [];
  const jack = modules.find((m) => m.kind === 'jack');
  const sw = modules.find((m) => m.kind === 'switch5' || m.kind === 'switch3');
  const positions = sw?.positions ?? 1;
  const hasPP = modules.some((m) => m.kind === 'pushpull' || m.kind === 'tonepp');

  const makeUF = (pos: number, pull: boolean): UF => {
    const uf = new UF();
    for (const w of wires) {
      if (w.disabled) continue;
      uf.union(w.from, w.to);
    }
    applyClosures(uf, pos, pull, modules);
    return uf;
  };

  // все «земляные» точки схемы
  const groundIds: string[] = [];
  for (const m of modules) for (const lug of m.lugs) if (lug.ground) groundIds.push(`${m.id}-${lug.key}`);
  for (const p of pickups) for (const lead of p.leads) if (lead.ground) groundIds.push(`${p.id}-${lead.key}`);

  // --- 1. целостность массы: каждая земля должна доходить до sleeve джека ---
  if (!jack) {
    problems.push({ level: 'fail', text: 'В схеме нет джека — сигналу некуда выходить' });
  } else {
    const uf = makeUF(switchPos, pullUp);
    const gndRoot = uf.find(`${jack.id}-sleeve`);
    for (const gid of groundIds) {
      if (uf.find(gid) !== gndRoot) {
        problems.push({ level: 'fail', text: `Масса висит в воздухе: ${describePoint(pickups, modules, gid)} — нет пути до джека (sleeve)` });
      }
    }
  }

  // --- 2. горячие выходы без проводов ---
  for (const p of pickups) {
    const hot = p.leads.find((l) => l.hot);
    if (!hot) continue;
    const hid = `${p.id}-${hot.key}`;
    if (!wires.some((w) => !w.disabled && (w.from === hid || w.to === hid))) {
      problems.push({ level: 'fail', text: `Горячий выход никуда не подключён: ${p.name} (${hot.full || hot.label})` });
    }
  }

  // --- 3. таблица «что играет» по всем позициям (и состояниям push-pull) ---
  for (let pos = 1; pos <= positions; pos++) {
    for (const pull of hasPP ? [false, true] : [false]) {
      const uf = makeUF(pos, pull);
      const gndRoots = new Set<string>();
      for (const gid of groundIds) gndRoots.add(uf.find(gid));
      const tipRoot = jack ? uf.find(`${jack.id}-tip`) : null;
      const act: string[] = [];
      for (const p of pickups) {
        const hot = p.leads.find((l) => l.hot);
        if (!hot) continue;
        const hid = `${p.id}-${hot.key}`;
        if (tipRoot && uf.find(hid) === tipRoot) {
          act.push(p.name + (gndRoots.has(uf.find(hid)) ? ' (расщеплён)' : ''));
        }
      }
      const suffix = hasPP ? ` · шток ${pull ? 'вытянут' : 'утоплен'}` : '';
      if (act.length) truth.push({ level: 'ok', text: `Поз.${pos}${suffix}: ${act.join(' + ')}` });
      else truth.push({ level: 'fail', text: `Поз.${pos}${suffix}: тишина — сигнал не доходит до джека` });
    }
  }

  // --- 4. отсечка (push-pull/DPDT): есть ли у штока путь на массу в каждом состоянии ---
  for (const m of modules) {
    if (m.kind !== 'pushpull' && m.kind !== 'tonepp') continue;
    const stateRes: { pull: boolean; ok: boolean; via: string }[] = [];
    for (const pull of [false, true]) {
      const uf = makeUF(1, pull); // первая позиция: банк B обычно замкнут именно здесь
      const gndRoots = new Set<string>();
      for (const gid of groundIds) gndRoots.add(uf.find(gid));
      // в pulled-состоянии общий столбца соединён с верхом, в push — с низом
      const lugsToCheck = pull ? ['lt', 'lm', 'rt', 'rm'] : ['lb', 'lm', 'rt', 'rm'];
      let ok = false;
      let via = '';
      for (const k of lugsToCheck) {
        const pid = `${m.id}-${k}`;
        if (!wires.some((w) => !w.disabled && (w.from === pid || w.to === pid))) continue;
        if (gndRoots.has(uf.find(pid))) { ok = true; via = k; break; }
      }
      stateRes.push({ pull, ok, via });
    }
    const pushOk = stateRes.find((s) => !s.pull)!.ok;
    const pullOk = stateRes.find((s) => s.pull)!.ok;
    if (!pushOk && !pullOk) {
      problems.push({
        level: 'warn',
        text: `Отсечка: у «${m.title}» нет пути на массу ни утопленным, ни вытянутым штоком — расщепление не сработает. Нужен провод от ЛН или ЛН-ветки (банк B) на корпус/массу.`,
      });
    } else if (!pushOk || !pullOk) {
      const bad = pushOk ? 'вытянут' : 'утоплен';
      const good = pushOk ? 'утоплен' : 'вытянут';
      problems.push({
        level: 'warn',
        text: `Отсечка: ${good} — масса есть ✓, ${bad} — пути на массу нет ✗. Проверь верхний/нижний пин соответствующей колонки: он должен вести на массу или на пин, замыкаемый на массу.`,
      });
    }
  }

  return { truth, problems };
}
