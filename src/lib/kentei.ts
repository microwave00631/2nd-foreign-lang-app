// 検定クイズ(ロシア語能力検定 4〜2級レベル)の出題ロジック。
// 間違えた問題 → 未出題 → 正解済み(古い順)の優先度で 1 セッションを組む。
// 2回連続で正解した問題は「習得」とみなし、後回しにする。
import { KENTEI_SKILLS, type KenteiLevel, type KenteiQuestion } from '../data/kenteiRu';
import { ASPECT_RULES } from '../data/aspectRu';

export interface KenteiRecord {
  id: string;
  level: KenteiLevel;
  seen: number;
  correct: number;
  wrong: number;
  /** 連続正解数(間違えると 0) */
  streak: number;
  lastAt: number;
}

export const MASTERED_STREAK = 2;
export const SESSION_SIZE = 10;

export type LevelFilter = KenteiLevel | 'all' | 'wrong';

export interface SessionQuestion extends KenteiQuestion {
  /** 表示順に並べ替えた選択肢と、その中での正解位置 */
  shuffled: string[];
  shuffledAnswer: number;
}

export function shuffle<T>(arr: T[], rand = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 0: 復習が必要(間違えた・まだ習得していない) / 1: 未出題 / 2: 習得済み */
export function bucketOf(rec?: KenteiRecord): 0 | 1 | 2 {
  if (!rec || rec.seen === 0) return 1;
  if (rec.streak >= MASTERED_STREAK) return 2;
  return 0;
}

export function isMastered(rec?: KenteiRecord) {
  return bucketOf(rec) === 2;
}

export function buildSession(
  bank: KenteiQuestion[],
  records: Map<string, KenteiRecord>,
  filter: LevelFilter,
  size = SESSION_SIZE,
  rand = Math.random,
): SessionQuestion[] {
  let pool = bank;
  if (filter === 'wrong') pool = bank.filter((q) => bucketOf(records.get(q.id)) === 0);
  else if (filter !== 'all') pool = bank.filter((q) => q.level === filter);

  const buckets: KenteiQuestion[][] = [[], [], []];
  for (const q of pool) buckets[bucketOf(records.get(q.id))].push(q);
  // 習得済みは最後に解いたのが古い順(同じ時刻ならランダム)
  const mastered = shuffle(buckets[2], rand).sort(
    (a, b) => (records.get(a.id)?.lastAt ?? 0) - (records.get(b.id)?.lastAt ?? 0),
  );
  const ordered = [...shuffle(buckets[0], rand), ...shuffle(buckets[1], rand), ...mastered];

  return shuffle(ordered.slice(0, size), rand).map((q) => withShuffledOptions(q, rand));
}

export function withShuffledOptions(q: KenteiQuestion, rand = Math.random): SessionQuestion {
  const order = shuffle(
    q.options.map((_, i) => i),
    rand,
  );
  return { ...q, shuffled: order.map((i) => q.options[i]), shuffledAnswer: order.indexOf(q.answer) };
}

/** 同じ解き方で解ける問題のグループ。体の問題はルール単位、それ以外は解法単位 */
export function practiceKey(q: KenteiQuestion) {
  return q.rule ? `rule:${q.rule}` : `skill:${q.skill}`;
}

/** 「わからない」の時に出す類題。同じ解法の問題から、同じ級 → 他の級の順に n 問 */
export function similarQuestions(q: KenteiQuestion, bank: KenteiQuestion[], n = 3, rand = Math.random): SessionQuestion[] {
  const key = practiceKey(q);
  const cands = bank.filter((c) => c.id !== q.id && practiceKey(c) === key);
  const ordered = [
    ...shuffle(
      cands.filter((c) => c.level === q.level),
      rand,
    ),
    ...shuffle(
      cands.filter((c) => c.level !== q.level),
      rand,
    ),
  ];
  return ordered.slice(0, n).map((c) => withShuffledOptions(c, rand));
}

/** 問題の解き方(解法名と考え方) */
export function solutionOf(q: KenteiQuestion): { name: string; howto: string; markers?: string } | undefined {
  if (q.rule) {
    const r = ASPECT_RULES.find((x) => x.key === q.rule);
    if (r) {
      const which = r.aspect === 'impf' ? '不完了体' : r.aspect === 'pf' ? '完了体' : '';
      return { name: `${r.name}${which && ` → ${which}`}`, howto: r.summary, markers: r.markers };
    }
  }
  const s = KENTEI_SKILLS.find((x) => x.key === q.skill);
  return s && { name: s.name, howto: s.howto };
}

export function nextRecord(prev: KenteiRecord | undefined, q: KenteiQuestion, ok: boolean, now: number): KenteiRecord {
  const base: KenteiRecord = prev ?? { id: q.id, level: q.level, seen: 0, correct: 0, wrong: 0, streak: 0, lastAt: 0 };
  return {
    ...base,
    level: q.level,
    seen: base.seen + 1,
    correct: base.correct + (ok ? 1 : 0),
    wrong: base.wrong + (ok ? 0 : 1),
    streak: ok ? base.streak + 1 : 0,
    lastAt: now,
  };
}

export function levelProgress(bank: KenteiQuestion[], records: Map<string, KenteiRecord>, level: KenteiLevel) {
  const qs = bank.filter((q) => q.level === level);
  return {
    total: qs.length,
    mastered: qs.filter((q) => isMastered(records.get(q.id))).length,
    review: qs.filter((q) => bucketOf(records.get(q.id)) === 0).length,
  };
}

/** ルールごとの成績(体トレーニング用)。正答率の低い順に並べるのに使う */
export function ruleStats(bank: KenteiQuestion[], records: Map<string, KenteiRecord>) {
  const out = new Map<string, { total: number; correct: number; wrong: number; review: number }>();
  for (const q of bank) {
    if (!q.rule) continue;
    const s = out.get(q.rule) ?? { total: 0, correct: 0, wrong: 0, review: 0 };
    const r = records.get(q.id);
    s.total++;
    s.correct += r?.correct ?? 0;
    s.wrong += r?.wrong ?? 0;
    if (bucketOf(r) === 0) s.review++;
    out.set(q.rule, s);
  }
  return out;
}

/** 正答率が低いルール(解いたことがあり 80% 未満、または要復習あり) */
export function weakRules(stats: ReturnType<typeof ruleStats>) {
  return [...stats.entries()]
    .filter(([, s]) => s.review > 0 || (s.correct + s.wrong > 0 && s.correct / (s.correct + s.wrong) < 0.8))
    .map(([k]) => k);
}
