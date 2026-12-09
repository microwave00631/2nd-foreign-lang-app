// 内蔵辞書(public/dict/*.json)を初回起動時に IndexedDB へ取り込む。
// dictVersionImported でバージョンゲートし、再インポートは version 更新時のみ。
import { db, getSettings, saveSettings, type DictEntry } from './schema';

interface RawDictFile {
  lang: DictLang;
  version: number;
  entries: {
    h: string; // headword
    r: string; // reading
    m: string; // meaningJa
    p?: string; // pos
    lv: string; // level
    t?: string[]; // tags
  }[];
}

type DictLang = 'zh' | 'th' | 'ru';

// ロシア語は「読む」で出会った単語が中心。内蔵辞書は基礎語の補充用
const DICT_URLS: Record<DictLang, string> = {
  zh: `${import.meta.env.BASE_URL}dict/zh.json`,
  th: `${import.meta.env.BASE_URL}dict/th.json`,
  ru: `${import.meta.env.BASE_URL}dict/ru.json`,
};

async function importLang(lang: DictLang): Promise<void> {
  const settings = await getSettings();
  let raw: RawDictFile;
  try {
    const res = await fetch(DICT_URLS[lang]);
    if (!res.ok) return;
    raw = await res.json();
  } catch {
    return; // オフラインかつ未precacheの場合のみ。次回起動で再試行。
  }
  // 古い設定には ru が無いので 0 扱い
  if (raw.version <= (settings.dictVersionImported[lang] ?? 0)) return;

  const rows: DictEntry[] = raw.entries.map((e, i) => ({
    lang,
    headword: e.h,
    reading: e.r,
    meaningJa: e.m,
    pos: e.p,
    level: e.lv,
    levelOrder: i, // 配列順 = 学習優先順
    tags: e.t ?? [],
  }));

  await db.transaction('rw', db.dictionary, async () => {
    await db.dictionary.where('[lang+headword]').between([lang, ''], [lang, '￿']).delete();
    await db.dictionary.bulkAdd(rows);
  });
  await saveSettings({
    dictVersionImported: { ...settings.dictVersionImported, [lang]: raw.version },
  });
}

export async function seedDictionaries(): Promise<void> {
  await importLang('zh');
  await importLang('th');
  await importLang('ru');
}
