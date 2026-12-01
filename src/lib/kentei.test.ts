import { describe, expect, it } from 'vitest';
import { KENTEI_RU } from '../data/kenteiRu';
import { buildSession, bucketOf, levelProgress, nextRecord, type KenteiRecord } from './kentei';

describe('検定クイズの問題集', () => {
  it('id が一意', () => {
    expect(new Set(KENTEI_RU.map((q) => q.id)).size).toBe(KENTEI_RU.length);
  });
  it.each(KENTEI_RU.map((q) => [q.id, q] as const))('%s の形式が正しい', (_, q) => {
    expect(q.sentence.split('___').length).toBe(2);
    expect(q.options.length).toBeGreaterThanOrEqual(2);
    expect(new Set(q.options).size).toBe(q.options.length);
    expect(q.answer).toBeGreaterThanOrEqual(0);
    expect(q.answer).toBeLessThan(q.options.length);
    expect(q.id.startsWith(`${q.level}-`)).toBe(true);
    expect(q.explain).not.toBe('');
    expect(q.skill, `${q.topic} の解法が未登録`).toBeTruthy();
  });
  it('各級に問題がある', () => {
    for (const l of ['4', '3', '2'] as const) expect(KENTEI_RU.filter((q) => q.level === l).length).toBeGreaterThan(20);
  });
});

describe('出題', () => {
  const q0 = KENTEI_RU[0];
  it('連続正解で習得、間違えると要復習に戻る', () => {
    let r = nextRecord(undefined, q0, true, 1);
    expect(bucketOf(r)).toBe(0);
    r = nextRecord(r, q0, true, 2);
    expect(bucketOf(r)).toBe(2);
    r = nextRecord(r, q0, false, 3);
    expect(bucketOf(r)).toBe(0);
    expect(r).toMatchObject({ seen: 3, correct: 2, wrong: 1, streak: 0 });
  });

  it('間違えた問題を優先し、選択肢の正解位置を保つ', () => {
    const wrongIds = KENTEI_RU.filter((q) => q.level === '4').slice(0, 3).map((q) => q.id);
    const recs = new Map<string, KenteiRecord>(
      wrongIds.map((id) => [id, nextRecord(undefined, KENTEI_RU.find((q) => q.id === id)!, false, 1)]),
    );
    const s = buildSession(KENTEI_RU, recs, '4', 10);
    expect(s).toHaveLength(10);
    for (const id of wrongIds) expect(s.map((q) => q.id)).toContain(id);
    for (const q of s) {
      expect(q.level).toBe('4');
      expect(q.shuffled[q.shuffledAnswer]).toBe(q.options[q.answer]);
    }
    expect(buildSession(KENTEI_RU, recs, 'wrong').map((q) => q.id).sort()).toEqual([...wrongIds].sort());
    expect(levelProgress(KENTEI_RU, recs, '4')).toMatchObject({ total: KENTEI_RU.filter((q) => q.level === '4').length, mastered: 0, review: 3 });
  });
});

import { ASPECT_RU, ASPECT_RULES } from '../data/aspectRu';
import { ruleStats, weakRules } from './kentei';

describe('体トレーニング', () => {
  it('問題の形式とルールが正しい', () => {
    const keys = new Set(ASPECT_RULES.map((r) => r.key));
    expect(new Set([...KENTEI_RU, ...ASPECT_RU].map((q) => q.id)).size).toBe(KENTEI_RU.length + ASPECT_RU.length);
    for (const q of ASPECT_RU) {
      expect(keys.has(q.rule!)).toBe(true);
      expect(q.options).toHaveLength(2);
      expect(q.sentence.split('___').length).toBe(2);
      const rule = ASPECT_RULES.find((r) => r.key === q.rule)!;
      // ルールが指す体と正解の体が食い違っていないこと
      if (rule.aspect !== 'mixed') expect(q.answer).toBe(rule.aspect === 'impf' ? 0 : 1);
    }
    for (const r of ASPECT_RULES) expect(ASPECT_RU.some((q) => q.rule === r.key)).toBe(true);
  });

  it('間違えたルールが苦手に入る', () => {
    const q = ASPECT_RU[0];
    const recs = new Map<string, KenteiRecord>([[q.id, nextRecord(undefined, q, false, 1)]]);
    const stats = ruleStats(ASPECT_RU, recs);
    expect(stats.get(q.rule!)).toMatchObject({ wrong: 1, review: 1 });
    expect(weakRules(stats)).toEqual([q.rule]);
  });
});

import { KENTEI_SKILLS } from '../data/kenteiRu';
import { practiceKey, similarQuestions, solutionOf } from './kentei';

describe('わからない → 類題', () => {
  const bank = [...KENTEI_RU, ...ASPECT_RU];

  it('どの問題にも解き方と、同じ解き方の類題が3問ある', () => {
    const skills = new Set(KENTEI_SKILLS.map((s) => s.key));
    for (const q of bank) {
      expect(skills.has(q.skill)).toBe(true);
      expect(solutionOf(q), q.id).toBeTruthy();
      const sim = similarQuestions(q, bank, 3);
      expect(sim, q.id).toHaveLength(3);
      for (const s of sim) {
        expect(s.id).not.toBe(q.id);
        expect(practiceKey(s)).toBe(practiceKey(q));
        expect(s.shuffled[s.shuffledAnswer]).toBe(s.options[s.answer]);
      }
      expect(new Set(sim.map((s) => s.id)).size).toBe(3);
    }
  });

  it('体の問題はルール単位で類題を探す', () => {
    const q = KENTEI_RU.find((x) => x.id === '2-15')!;
    expect(q.rule).toBe('prohibit');
    for (const s of similarQuestions(q, bank, 3)) expect(s.rule).toBe('prohibit');
    expect(solutionOf(q)?.name).toContain('不完了体');
  });

  it('同じ級の類題を優先する', () => {
    const q = KENTEI_RU.find((x) => x.id === '4-44')!;
    for (const s of similarQuestions(q, bank, 3)) expect(s.level).toBe('4');
  });
});
