/** Every word the player reads, in Kazakh, Russian and English. */
import type { Language } from '../Client/settings.ts';
import type { Text3 } from '../Maps/types.ts';

const t = (kk: string, ru: string, en: string): Text3 => ({ kk, ru, en });
export const TEXT = {
  // ---- first screen and pause
  play: t('Ойнау', 'Играть', 'Play'), resume: t('Жалғастыру', 'Продолжить', 'Continue'), again: t('Басынан бастау', 'Начать заново', 'Start over'), back: t('Артқа', 'Назад', 'Back'),
  mission: t('Жаттығу. Қалада {0} нысана тұр, оқ таусылмайды.', 'Тренировка. В городе {0} мишени, патроны не кончаются.', 'Practice. {0} targets in the town, ammunition never runs out.'),
  paused: t('Ойын кідіріп тұр.', 'Игра на паузе.', 'The game is paused.'), full: t('Толық экран', 'Во весь экран', 'Full screen'), window: t('Терезеге оралу', 'Выйти из полного экрана', 'Leave full screen'),
  // ---- loading
  files: t('Файлдар жүктеліп жатыр', 'Загружаются файлы', 'Loading files'), map: t('Қала тұрғызылып жатыр', 'Строится город', 'Building the town'), textures: t('Кірпіш, ағаш пен тас дайындалып жатыр', 'Готовятся кирпич, дерево и камень', 'Preparing brick, wood and stone'),
  level: t('Күн сәулесі түсіп жатыр', 'Восходит солнце', 'Letting the sun in'), warm: t('Соңғы дайындық', 'Последние приготовления', 'Last preparations'),
  // ---- rack
  rack: t('Қару сөресі', 'Оружейная стойка', 'Weapon rack'), primary: t('Негізгі қару', 'Основное оружие', 'Main weapon'), sidearm: t('Тапанша', 'Пистолет', 'Sidearm'), inHand: t('Қолыңызда', 'У вас в руках', 'In your hands'),
  damage: t('Зақымы', 'Урон', 'Damage'), magazine: t('Оқжатары', 'Магазин', 'Magazine'), rate: t('Минутына оқ', 'Выстрелов в минуту', 'Shots per minute'), speed: t('Жүгіру жылдамдығы', 'Скорость бега', 'Running speed'), scoped: t('Көздеуіші бар', 'Есть прицел', 'Has a scope'), pick: t('Сөреден бір негізгі қару мен бір тапанша алыңыз.', 'Возьмите со стойки одно основное оружие и один пистолет.', 'Take one main weapon and one sidearm from the rack.'),
  // ---- settings
  settings: t('Баптаулар', 'Настройки', 'Settings'), language: t('Тіл', 'Язык', 'Language'), sensitivity: t('Тінтуір сезімталдығы', 'Чувствительность мыши', 'Mouse sensitivity'), touchSense: t('Бұрылу жылдамдығы', 'Скорость поворота', 'Turning speed'), invert: t('Жоғары мен төменді ауыстыру', 'Поменять верх и низ', 'Swap up and down'),
  master: t('Жалпы дыбыс', 'Общая громкость', 'Overall volume'), effects: t('Атыс пен қадам', 'Выстрелы и шаги', 'Shots and steps'), ambience: t('Қаланың дыбысы', 'Звуки города', 'Sounds of the town'), brightness: t('Жарықтық', 'Яркость', 'Brightness'), quality: t('Сурет сапасы', 'Качество картинки', 'Picture quality'),
  auto: t('Авто', 'Авто', 'Auto'), low: t('Төмен', 'Низкое', 'Low'), medium: t('Орташа', 'Среднее', 'Medium'), high: t('Жоғары', 'Высокое', 'High'), ultra: t('Ең жоғары', 'Наивысшее', 'Highest'), apply: t('Қаланы қайта жүктеп қолдану', 'Применить и загрузить город заново', 'Apply and load the town again'),
  // ---- keys
  keyMove: t('Жүру', 'Идти', 'Walk'), keyFire: t('Ату', 'Стрелять', 'Fire'), keyAim: t('Көздеу, сұғу', 'Прицел, укол', 'Scope, stab'), keyJump: t('Секіру', 'Прыжок', 'Jump'), keyDuck: t('Еңкею', 'Присесть', 'Crouch'), keySlow: t('Дыбыссыз жүру', 'Идти тихо', 'Walk silently'), keyReload: t('Оқтау', 'Перезарядить', 'Reload'), keyWeapon: t('Қару ауыстыру', 'Сменить оружие', 'Change weapon'), keyLast: t('Алдыңғы қару', 'Прошлое оружие', 'Previous weapon'), keyInspect: t('Қаруды қарау', 'Осмотреть оружие', 'Look at the weapon'), keyPause: t('Кідірту', 'Пауза', 'Pause'),
  mouse: t('Тінтуір', 'Мышь', 'Mouse'), leftButton: t('Сол жақ батырма', 'Левая кнопка', 'Left button'), rightButton: t('Оң жақ батырма', 'Правая кнопка', 'Right button'), space: t('Бос орын', 'Пробел', 'Space'), look: t('Айналаға қарау', 'Смотреть', 'Look around'),
  touchHelp: t('Экранның сол жағымен жүресіз, оң жағымен қарайсыз. Қалғанына батырмалар бар.', 'Левой стороной экрана вы идёте, правой смотрите. Для остального есть кнопки.', 'Walk with the left side of the screen, look with the right. There are buttons for the rest.'),
  // ---- display
  health: t('Денсаулық', 'Здоровье', 'Health'), rounds: t('Оқ', 'Патроны', 'Rounds'), accuracy: t('Дәлдік', 'Точность', 'Accuracy'), targets: t('Құлаған нысана', 'Мишеней сбито', 'Targets down'), heads: t('Басқа тигені', 'В голову', 'Headshots'), reloadHint: t('{0} — оқтау', '{0} — перезарядить', '{0} — reload'), rackHint: t('B — қару сөресі, Esc — кідірту', 'B — оружейная стойка, Esc — пауза', 'B — weapon rack, Esc — pause'),
  fell: t('Тым биіктен құладыңыз. Қазір қайта басталады.', 'Вы упали с большой высоты. Сейчас начнём заново.', 'You fell from too high. Starting again in a moment.'),
  // ---- when something is wrong
  noWebgl: t('Бұл браузер үш өлшемді суретті көрсете алмайды (WebGL 2 керек). Chrome, Edge не Firefox-тың жаңа нұсқасын ашып, баптауларынан аппараттық жеделдетуді қосыңыз.', 'Этот браузер не показывает трёхмерную графику (нужен WebGL 2). Откройте новую версию Chrome, Edge или Firefox и включите в настройках аппаратное ускорение.', 'This browser cannot show 3D graphics (WebGL 2 is needed). Open a recent Chrome, Edge or Firefox and turn on hardware acceleration in its settings.'),
  noFiles: t('Қала файлдары жүктелмеді. Байланысты тексеріп, қайта жүктеңіз.', 'Файлы города не загрузились. Проверьте соединение и загрузите заново.', 'The files of the town did not load. Check the connection and load again.'), lost: t('Видеокарта суретті салуды тоқтатты. Қаланы қайта жүктеңіз.', 'Видеокарта перестала рисовать. Загрузите город заново.', 'The graphics card stopped drawing. Load the town again.'), broken: t('Ойын іске қосылмады. Қайта жүктеп көріңіз.', 'Игра не запустилась. Попробуйте загрузить заново.', 'The game did not start. Try to load it again.'), reload: t('Қайта жүктеу', 'Загрузить заново', 'Load again'),
} satisfies Record<string, Text3>;
export type TextKey = keyof typeof TEXT;

let now: Language = 'kk';
export function setLanguage(l: Language): void { now = l; }
export const language = (): Language => now;
/** The text in the chosen language; {0}, {1}.. are replaced by the values. */
export const say = (k: TextKey | Text3, ...v: (string | number)[]): string => (typeof k === 'string' ? TEXT[k] : k)[now].replace(/\{(\d)\}/g, (_, i: string) => String(v[+i] ?? ''));
