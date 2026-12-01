import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../db/schema';
import { KENTEI_LEVELS, KENTEI_RU } from '../data/kenteiRu';
import {
  buildSession,
  similarQuestions,
  solutionOf,
  levelProgress,
  nextRecord,
  bucketOf,
  type KenteiRecord,
  type LevelFilter,
  type SessionQuestion,
} from '../lib/kentei';
import { SpeakButton } from '../components/SpeakButton';
import { ASPECT_LABEL, ASPECT_RU, ASPECT_RULES } from '../data/aspectRu';

type Phase = 'menu' | 'quiz' | 'done';

export function KenteiPage() {
  const [records, setRecords] = useState<Map<string, KenteiRecord>>(new Map());
  const [phase, setPhase] = useState<Phase>('menu');
  const [filter, setFilter] = useState<LevelFilter>('4');
  const [questions, setQuestions] = useState<SessionQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);

  useEffect(() => {
    db.kentei.toArray().then((rs) => setRecords(new Map(rs.map((r) => [r.id, r]))));
  }, []);

  const start = (f: LevelFilter) => {
    const qs = buildSession(KENTEI_RU, records, f);
    if (qs.length === 0) return;
    setFilter(f);
    setQuestions(qs);
    setIndex(0);
    setResults([]);
    setPhase('quiz');
  };

  const answer = async (q: SessionQuestion, ok: boolean) => {
    const rec = nextRecord(records.get(q.id), q, ok, Date.now());
    setRecords((m) => new Map(m).set(q.id, rec));
    setResults((r) => [...r, ok]);
    await db.kentei.put(rec);
  };

  const practiced = async (q: SessionQuestion, ok: boolean) => {
    const rec = nextRecord(records.get(q.id), q, ok, Date.now());
    setRecords((m) => new Map(m).set(q.id, rec));
    await db.kentei.put(rec);
  };

  const reviewCount = KENTEI_RU.filter((q) => bucketOf(records.get(q.id)) === 0).length;

  if (phase === 'menu') {
    return (
      <div>
        <h1>検定クイズ</h1>
        <p className="muted" style={{ fontSize: '0.85rem', lineHeight: 1.6 }}>
          ロシア語能力検定 4〜2級レベルの文法問題。間違えた問題は優先して出題され、2回連続で正解すると習得になります。
        </p>
        {KENTEI_LEVELS.map(({ level, label, hint }) => {
          const p = levelProgress(KENTEI_RU, records, level);
          return (
            <button key={level} className="card kentei-level" onClick={() => start(level)}>
              <div className="kentei-level-head">
                <b>{label}</b>
                <span className="muted">
                  習得 {p.mastered}/{p.total}
                  {p.review > 0 && <> ・ 要復習 {p.review}</>}
                </span>
              </div>
              <div className="quiz-progress" style={{ margin: '8px 0 6px' }}>
                <div style={{ width: `${(p.mastered / p.total) * 100}%` }} />
              </div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                {hint}
              </div>
            </button>
          );
        })}
        <button className="btn-secondary" style={{ width: '100%', marginTop: 4 }} onClick={() => start('all')}>
          🎲 全級ミックス
        </button>
        <button
          className="btn-secondary"
          style={{ width: '100%', marginTop: 10 }}
          disabled={reviewCount === 0}
          onClick={() => start('wrong')}
        >
          🔁 間違えた問題だけ({reviewCount}問)
        </button>
        <Link to="/aspect">
          <button className="btn-secondary" style={{ width: '100%', marginTop: 10 }}>
            ⏳ 完了体・不完了体を集中トレーニング
          </button>
        </Link>
      </div>
    );
  }

  if (phase === 'done') {
    const score = results.filter(Boolean).length;
    const missed = questions.filter((_, i) => !results[i]);
    return (
      <div>
        <h1>検定クイズ</h1>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2.2rem', fontWeight: 700 }}>
            {score} / {questions.length}
          </div>
          <div className="muted">{score === questions.length ? '全問正解!' : '間違えた問題は次回優先して出題されます'}</div>
        </div>
        {missed.length > 0 && (
          <div className="card kentei-missed">
            <b>間違えた問題</b>
            {missed.map((q) => (
              <div key={q.id} className="kentei-missed-row">
                <div lang="ru">{fill(q.sentence, q.options[q.answer])}</div>
                <div className="muted">
                  {q.topic}: {q.explain}
                </div>
              </div>
            ))}
          </div>
        )}
        <button className="btn-primary" onClick={() => start(filter)}>
          もう一回
        </button>
        <button className="btn-secondary" style={{ marginTop: 10, width: '100%' }} onClick={() => setPhase('menu')}>
          級を選び直す
        </button>
        <Link to="/">
          <button className="btn-secondary" style={{ marginTop: 10, width: '100%' }}>
            ホームへ
          </button>
        </Link>
      </div>
    );
  }

  const q = questions[index];
  return (
    <div>
      <h1>検定クイズ</h1>
      <div className="quiz-progress">
        <div style={{ width: `${(index / questions.length) * 100}%` }} />
      </div>
      <KenteiCard
        key={`${q.id}:${index}`}
        q={q}
        onAnswer={(ok) => void answer(q, ok)}
        onPractice={(p, ok) => void practiced(p, ok)}
        onNext={() => (index + 1 >= questions.length ? setPhase('done') : setIndex(index + 1))}
      />
    </div>
  );
}

export function KenteiCard({
  q,
  onAnswer,
  onNext,
  onPractice,
}: {
  q: SessionQuestion;
  onAnswer: (ok: boolean) => void;
  onNext: () => void;
  /** 「わからない」の後の類題を解いた時(成績だけ記録し、セッションの点数には入れない) */
  onPractice?: (q: SessionQuestion, ok: boolean) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [practice, setPractice] = useState<SessionQuestion[] | null>(null);
  const gaveUp = practice !== null;
  const done = picked !== null || gaveUp;
  const ok = picked === q.shuffledAnswer;
  const filled = fill(q.sentence, q.shuffled[q.shuffledAnswer]);

  const pick = (i: number) => {
    if (done) return;
    setPicked(i);
    onAnswer(i === q.shuffledAnswer);
  };

  // あてずっぽうで当たっても意味がないので、わからない時は不正解扱いにして解き方と類題を出す
  const giveUp = () => {
    if (done) return;
    setPractice(similarQuestions(q, PRACTICE_BANK, 3));
    onAnswer(false);
  };

  return (
    <div className="card case-card">
      <div className="muted kentei-meta">
        {q.level}級{done && <>・{q.topic}</>}
      </div>
      <QuestionBody q={q} picked={picked} done={done} onPick={pick} />
      {!done && (
        <button className="btn-secondary kentei-giveup" onClick={giveUp}>
          🤔 わからない
        </button>
      )}
      {done && (
        <>
          <div className={`answer-feedback ${ok ? 'ok' : 'ng'}`}>
            {ok ? '⭕ 正解!' : gaveUp ? `🤔 正解: ${q.shuffled[q.shuffledAnswer]}` : `❌ 正解: ${q.shuffled[q.shuffledAnswer]}`}
          </div>
          <div className="case-explain" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1 }}>{q.explain}</span>
            <SpeakButton text={filled} lang="ru" />
          </div>
          {gaveUp && <SolutionNote q={q} />}
          {q.rule && <AspectNote q={q} />}
          {practice && practice.length > 0 && (
            <div className="kentei-practice">
              <div className="kentei-practice-head">同じ解き方で解ける問題</div>
              {practice.map((p, i) => (
                <PracticeItem key={p.id} n={i + 1} q={p} onAnswer={(r) => onPractice?.(p, r)} />
              ))}
            </div>
          )}
          <button className="btn-primary" onClick={onNext}>
            次へ
          </button>
        </>
      )}
    </div>
  );
}

const PRACTICE_BANK = [...KENTEI_RU, ...ASPECT_RU];

function QuestionBody({
  q,
  picked,
  done,
  onPick,
}: {
  q: SessionQuestion;
  picked: number | null;
  done: boolean;
  onPick: (i: number) => void;
}) {
  return (
    <>
      <div className="kentei-sentence" lang="ru">
        {done ? fill(q.sentence, q.shuffled[q.shuffledAnswer]) : q.sentence}
      </div>
      <div className="muted case-lemma">{q.ja}</div>
      <div className="quiz-options">
        {q.shuffled.map((o, i) => {
          let cls = '';
          if (done) {
            if (i === q.shuffledAnswer) cls = 'correct';
            else if (i === picked) cls = 'wrong';
          }
          return (
            <button key={i} className={cls} lang="ru" onClick={() => onPick(i)}>
              {o}
            </button>
          );
        })}
      </div>
    </>
  );
}

function SolutionNote({ q }: { q: SessionQuestion }) {
  const s = solutionOf(q);
  if (!s) return null;
  return (
    <div className="kentei-solution">
      <div className="kentei-solution-head">💡 解き方: {s.name}</div>
      <div>{s.howto}</div>
      {s.markers && (
        <div className="muted">
          目印: <span lang="ru">{s.markers}</span>
        </div>
      )}
    </div>
  );
}

function PracticeItem({ n, q, onAnswer }: { n: number; q: SessionQuestion; onAnswer: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const done = picked !== null;
  const pick = (i: number) => {
    if (done) return;
    setPicked(i);
    onAnswer(i === q.shuffledAnswer);
  };
  return (
    <div className="kentei-practice-item">
      <div className="muted kentei-meta">
        類題 {n}({q.level}級)
      </div>
      <QuestionBody q={q} picked={picked} done={done} onPick={pick} />
      {done && (
        <div className="case-explain">
          {picked === q.shuffledAnswer ? '⭕ ' : '❌ '}
          {q.explain}
        </div>
      )}
    </div>
  );
}

export function fill(sentence: string, word: string) {
  return sentence.replace('___', word).replace(/\s+([.,!?])/g, '$1');
}

function AspectNote({ q }: { q: SessionQuestion }) {
  const rule = ASPECT_RULES.find((r) => r.key === q.rule);
  return (
    <div className="aspect-note">
      {q.options.length === 2 && (
        <div lang="ru">
          {ASPECT_LABEL.map((label, i) => (
            <span key={label} className={i === q.answer ? 'on' : ''}>
              {label}: {q.options[i]}
            </span>
          ))}
        </div>
      )}
      {rule && (
        <div className="muted">
          <b>{rule.name}</b> — {rule.summary}
          {rule.markers && <>(目印: <span lang="ru">{rule.markers}</span>)</>}
        </div>
      )}
    </div>
  );
}
