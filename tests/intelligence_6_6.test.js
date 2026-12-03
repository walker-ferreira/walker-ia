import { test, describe } from 'node:test';
import assert from 'node:assert';
import { compactText, compactFiles } from '../core/context_compactor.js';
import { independentReview } from '../core/independent_review.js';

describe('Context Compactor (Fase 6.6)', () => {
  test('texto curto não muda', () => {
    assert.equal(compactText('curto', { maxChars: 100 }), 'curto');
  });
  test('texto longo é compactado com marcador', () => {
    const big = 'a'.repeat(5000);
    const r = compactText(big, { maxChars: 1000 });
    assert.ok(r.length < big.length);
    assert.match(r, /compactados/);
  });
  test('compactFiles respeita orçamento', () => {
    const files = [{ path: 'a', content: 'x'.repeat(3000) }, { path: 'b', content: 'y'.repeat(3000) }];
    const r = compactFiles(files, { maxChars: 2000 });
    assert.equal(r.length, 2);
    assert.ok(r[0].content.length < 3000);
  });
});

describe('Independent Review (Fase 6.6)', () => {
  test('retorna limitação honesta sem provedor', async () => {
    // stub: força falha determinística
    const m = await import('../connectors/ai_connector.js');
    const orig = m.aiConnector.generateText;
    m.aiConnector.generateText = async () => { throw new Error('sem provedor'); };
    try {
      const r = await independentReview({ finalStatus: 'success' });
      assert.equal(r.ok, false);
      assert.ok(r.reason);
    } finally {
      m.aiConnector.generateText = orig;
    }
  });
});