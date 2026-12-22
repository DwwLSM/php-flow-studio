import { describe, expect, it } from 'vitest';
import {
  GLOSSARY,
  GLOSSARY_IDS,
  glossAttrs,
  glossaryTitle,
  isGlossaryId,
  placeGlossary,
  type GlossaryId,
} from '../src/glossary';
import type { Language, NodeId } from '../src/engine/types';
import { normalizeLanguage } from '../src/i18n';

const LANGS: Language[] = ['en', 'zh-Hans', 'zh-Hant'];
const ALL_NODE_IDS: NodeId[] = ['browser', 'server', 'gate', 'filter', 'session', 'sql', 'mysql', 'response'];

function everyString(): string {
  const out: string[] = [];
  for (const id of GLOSSARY_IDS) {
    const e = GLOSSARY[id];
    out.push(e.term);
    for (const lang of LANGS) out.push(e.title[lang === 'en' ? 'en' : lang === 'zh-Hans' ? 'zhHans' : 'zhHant']);
    out.push(e.body.en, e.body.zhHans, e.body.zhHant, e.contrast.en, e.contrast.zhHans, e.contrast.zhHant);
  }
  return out.join('\n');
}

describe('glossary data', () => {
  it('covers all 12 concepts and every actor owns an entry', () => {
    expect(GLOSSARY_IDS.length).toBe(12);
    for (const node of ALL_NODE_IDS) expect(GLOSSARY_IDS).toContain(node);
    for (const extra of ['mysql-connect', 'get', 'post', 'cookie'] as GlossaryId[]) expect(GLOSSARY_IDS).toContain(extra);
  });

  it('every entry is complete in all three languages and carries a tone', () => {
    for (const id of GLOSSARY_IDS) {
      const e = GLOSSARY[id];
      expect(e.term.trim().length, id + ' term').toBeGreaterThan(1);
      expect(e.tone.length, id + ' tone').toBeGreaterThan(1);
      expect(e.title.en.trim().length, id + ' title.en').toBeGreaterThan(0);
      expect(e.title.zhHans.trim().length, id + ' title.zhHans').toBeGreaterThan(0);
      expect(e.title.zhHant.trim().length, id + ' title.zhHant').toBeGreaterThan(0);
      for (const [label, text] of [
        ['body.en', e.body.en],
        ['body.zhHans', e.body.zhHans],
        ['body.zhHant', e.body.zhHant],
        ['contrast.en', e.contrast.en],
        ['contrast.zhHans', e.contrast.zhHans],
        ['contrast.zhHant', e.contrast.zhHant],
      ] as const) {
        expect(text.trim().length, id + ' ' + label).toBeGreaterThan(10);
        expect(text.split('\n').length, id + ' ' + label + ' single paragraph').toBe(1);
      }
      // Simplified and Traditional copy are genuinely different, not a character map of each other.
      expect(e.body.zhHans === e.body.zhHant, id + ' zhHans/zhHant differ').toBe(false);
      expect(e.contrast.zhHans === e.contrast.zhHant, id + ' contrast differ').toBe(false);
    }
  });

  it('title reads "localized name · canonical English term" and collapses duplicates', () => {
    expect(glossaryTitle(GLOSSARY.session, 'zh-Hant')).toBe('伺服器工作階段 · Session');
    expect(glossaryTitle(GLOSSARY.session, 'zh-Hans')).toBe('服务器会话 · Session');
    expect(glossaryTitle(GLOSSARY.session, 'en')).toBe('Session');
    expect(glossaryTitle(GLOSSARY.browser, 'en')).toBe('Browser · Client');
    expect(glossaryTitle(GLOSSARY.gate, 'zh-Hant')).toBe('驗證閘門 · empty() / die()');
    expect(glossaryTitle(GLOSSARY.get, 'zh-Hant')).toBe('URL 查詢參數 · $_GET');
    expect(glossaryTitle(GLOSSARY.post, 'zh-Hans')).toBe('表单请求体 · $_POST');
    expect(glossaryTitle(GLOSSARY.mysql, 'en')).toBe('MySQL database · Table / Field / Record');
    expect(glossaryTitle(GLOSSARY['mysql-connect'], 'zh-Hant')).toBe('MySQLi 連線 · new mysqli');
  });

  it('Traditional Chinese uses natural HK computing terminology', () => {
    expect(GLOSSARY.session.body.zhHant).toContain('無狀態協定');
    expect(GLOSSARY.session.body.zhHant).toContain('工作階段');
    expect(GLOSSARY.session.body.zhHant).toContain('伺服器');
    expect(GLOSSARY.gate.body.zhHant).toContain('存在性檢驗');
    expect(GLOSSARY.gate.body.zhHant).toContain('數據有效性檢驗');
    expect(GLOSSARY.sql.body.zhHant).toContain('預備語句');
    expect(GLOSSARY.mysql.body.zhHant).toContain('資料表');
    expect(GLOSSARY.mysql.body.zhHant).toContain('欄位');
    expect(GLOSSARY.mysql.body.zhHant).toContain('記錄');
    expect(GLOSSARY.mysql.body.zhHant).toContain('主鍵');
    expect(GLOSSARY.filter.body.zhHant).toContain('跳脫');
    expect(GLOSSARY.filter.contrast.zhHant).toContain('SQL 注入');
    expect(GLOSSARY.browser.body.zhHant).toContain('用戶端');
    expect(GLOSSARY.server.body.zhHant).toContain('伺服器端');
    expect(GLOSSARY.cookie.body.zhHant).toContain('瀏覽器');
  });

  it('concept facts match the proposal', () => {
    expect(GLOSSARY.get.contrast.en.toLowerCase()).toContain('never use it for secrets');
    expect(GLOSSARY.post.contrast.en).toContain('not encrypted');
    expect(GLOSSARY.sql.contrast.en).toContain("' OR '1'='1");
    expect(GLOSSARY.sql.body.en).toContain('?');
    expect(GLOSSARY['mysql-connect'].term).toBe('new mysqli');
    expect(GLOSSARY.cookie.term).toBe('setcookie()');
    expect(GLOSSARY.gate.term).toContain('empty()');
    expect(GLOSSARY.gate.term).toContain('die()');
    expect(GLOSSARY.filter.term).toContain('trim()');
    expect(GLOSSARY.filter.term).toContain('htmlspecialchars()');
    expect(GLOSSARY.sql.term).toBe('Prepared statement');
    expect(GLOSSARY.session.body.en).toContain('PHPSESSID');
    expect(GLOSSARY.session.body.en).toContain('stateless');
  });

  it('never carries exam or curriculum labels', () => {
    const text = everyString();
    expect(/\bDSE\b|\bExam Focus\b|\bexam\b|\bcurriculum\b|\bsyllabus\b|考試|考试/i.test(text)).toBe(false);
  });

  it('glossAttrs and isGlossaryId are safe', () => {
    expect(glossAttrs('gate')).toEqual({ 'data-gloss': 'gate', tabIndex: 0 });
    expect(isGlossaryId('browser')).toBe(true);
    expect(isGlossaryId('mysql-connect')).toBe(true);
    expect(isGlossaryId('nope')).toBe(false);
    expect(isGlossaryId(null)).toBe(false);
    expect(isGlossaryId('toString')).toBe(false);
    expect(normalizeLanguage('zh-HK')).toBe('zh-Hant');
  });
});

describe('placeGlossary (viewport clamp)', () => {
  const viewport = { width: 1440, height: 900 };
  const card = { width: 356, height: 150 };

  it('centers below the trigger when there is room', () => {
    const p = placeGlossary({ left: 500, top: 200, width: 100, height: 20 }, card, viewport);
    expect(p).toEqual({ left: 372, top: 230, placement: 'bottom' });
  });

  it('clamps to the left viewport edge', () => {
    const p = placeGlossary({ left: 4, top: 200, width: 40, height: 20 }, card, viewport);
    expect(p.left).toBe(8);
    expect(p.top).toBe(230);
  });

  it('clamps to the right viewport edge', () => {
    const p = placeGlossary({ left: 1400, top: 200, width: 30, height: 20 }, card, viewport);
    expect(p.left).toBe(1440 - 8 - 356);
    expect(p.left + card.width).toBeLessThanOrEqual(1440 - 8);
  });

  it('flips above when the trigger sits near the bottom', () => {
    const p = placeGlossary({ left: 600, top: 820, width: 100, height: 20 }, card, viewport);
    expect(p.placement).toBe('top');
    expect(p.top).toBe(820 - 10 - 150);
    expect(p.top + card.height).toBeLessThanOrEqual(820);
  });

  it('stays inside a tiny viewport when neither side fits', () => {
    const small = { width: 300, height: 220 };
    const narrowCard = { width: 284, height: 150 }; // CSS max-width keeps the card <= 100vw - 16px
    const p = placeGlossary({ left: 120, top: 100, width: 60, height: 20 }, narrowCard, small);
    expect(p.left).toBeGreaterThanOrEqual(8);
    expect(p.left + narrowCard.width).toBeLessThanOrEqual(300 - 8);
    expect(p.top).toBeGreaterThanOrEqual(8);
    expect(p.top + narrowCard.height).toBeLessThanOrEqual(220 - 8);
    expect(['top', 'bottom']).toContain(p.placement);
  });

  it('never returns negative or overflowing coordinates across a sweep', () => {
    for (let ax = -20; ax <= 1460; ax += 37) {
      for (let ay = -20; ay <= 920; ay += 41) {
        const p = placeGlossary({ left: ax, top: ay, width: 80, height: 20 }, card, viewport);
        expect(p.left).toBeGreaterThanOrEqual(8);
        expect(p.left + card.width).toBeLessThanOrEqual(1440 - 8 + 0.001);
        expect(p.top).toBeGreaterThanOrEqual(8);
        expect(p.top + card.height).toBeLessThanOrEqual(900 - 8 + 0.001);
      }
    }
  });

  it('mobile viewport clamps a full-width card', () => {
    const mobile = { width: 390, height: 844 };
    const mobileCard = { width: 374, height: 190 };
    const p = placeGlossary({ left: 300, top: 500, width: 80, height: 20 }, mobileCard, mobile);
    expect(p.left).toBe(8);
    expect(p.left + mobileCard.width).toBeLessThanOrEqual(390 - 8);
    expect(p.top).toBeGreaterThanOrEqual(8);
    expect(p.top + mobileCard.height).toBeLessThanOrEqual(844 - 8);
  });
});
