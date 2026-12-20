// Главная пишет начало истории без таблицы корпуса (landing.js, «живая модель»). Это верно, только пока у каждого
// заказа PICKS_ALL два первых предложения без таблицы совпадают со студией (со штрафом с учётом корпуса) токен в
// токен, вместе с вероятностями кандидатов. Запуск: node web/engine/test_landing.mjs (после смены весов, PICKS_ALL или DEF)
import { readFileSync } from 'node:fs';
import { loadEngine, Engine, Corpus } from './engine.js';
import { DEF, PICKS_ALL } from '../core.js';
const W = new URL('..', import.meta.url).pathname;
const e = await loadEngine(new Uint8Array(readFileSync(W + 'model-8bit.bin')));
const corpus = new Corpus(new Uint8Array(readFileSync(W + 'corpus-4grams.bin')));
const ends = (tok) => /[.!?]["']?\s*$/.test(tok);
function run(words, seed, cp) {
  e.corpus = cp ? corpus : null;
  e.settings({ temperature: DEF.temperature, topK: DEF.topK, seed, wbBase: DEF.wbBase, wbTau: DEF.wbTau, wbStart: DEF.wbStart,
    fsm: DEF.fsm, corpusPenalty: cp, minP: DEF.minP, maxNew: DEF.maxNew });
  const out = []; let k = 0;
  for (const s of e.run(Engine.orderPrompt(words), words).steps) {
    if (s.kind !== 'gen' || s.output <= 2) continue;
    out.push(e.tokenText[s.output] + ' ' + s.topk.slice(0, 4).map((c) => e.tokenText[c.tok] + c.p.toFixed(5)).join());
    if (ends(e.tokenText[s.output]) && ++k === 2) break;
  }
  return out.join('\n');
}
let bad = 0;
for (const [ws, , seed] of PICKS_ALL) {
  const words = ws.split(/[ ,]+/).join(', '), same = run(words, seed, true) === run(words, seed, false);
  console.log(`${same ? 'ok  ' : 'DIFF'} ${ws} (seed ${seed})`); bad += !same;
}
if (bad) { console.log('главной нужна таблица корпуса: начало истории расходится со студией'); process.exit(1); }
