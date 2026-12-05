/**
 * Independent Review (Fase 6.6)
 *
 * Revisão INDEPENDENTE de resultados: uma segunda opinião que usa um
 * provedor/modelo DIFERENTE do que gerou o resultado (quando disponível),
 * para reduzir viés de auto-avaliação. Retorna veredito + sugestões.
 * Não inventa: se IA indisponível, retorna limitação honesta.
 */
import { auditLogger } from './audit_logger.js';
import { MegaPromptBuilder } from './mega_prompts.js';

let _ai = null;
async function ai() {
  if (_ai) return _ai;
  const m = await import('../connectors/ai_connector.js');
  _ai = m.aiConnector;
  return _ai;
}

/** Extrai um resumo compacto do resultado para revisão. */
function summarize(report) {
  const parts = [
    `Status: ${report.finalStatus || 'n/a'}`,
    `Testes: ${report.testSummary ? `${report.testSummary.passed || 0}/${report.testSummary.total || 0}` : 'n/a'}`,
    `Arquivos: ${report.filesChanged || (report.steps ? report.steps.length : 0)}`,
    report.failureReason ? `Falha: ${report.failureReason}` : '',
    report.note ? `Nota: ${String(report.note).slice(0, 200)}` : ''
  ];
  return parts.filter(Boolean).join(' | ');
}

/**
 * Revisão independente. preferredModelExcl: modelo usado na geração (evita repetir).
 * Retorna { ok, verdict, suggestions, reviewer } ou { ok:false, reason }.
 */
export async function independentReview(report, { excludeModel = null, maxTokens = 400 } = {}) {
  try {
    const connector = await ai();
    // Tenta selecionar um modelo diferente do used na geração.
    let preferred = 'auto';
    try {
      const { selectBestModel } = await import('./smart_model_selector.js');
      const sel = selectBestModel('review');
      if (sel.model && sel.model !== excludeModel) preferred = sel.model;
    } catch {}
    const summary = summarize(report);
    const reply = await connector.generateText({
      prompt: `Revise criticamente este resultado de pipeline de desenvolvimento.\n${summary}\n\nAponte problemas reais e veredito (APROVADO / REVISAR / REPROVADO) com justificativa objetiva.`,
      systemPrompt: MegaPromptBuilder.forCodeReview('ULTRA'),
      mode: 'SMART',
      preferredModel: preferred,
      taskHint: 'revisao_independente',
      maxTokens
    });
    const verdict = /REPROVAD/i.test(reply) ? 'reprovado' : /REVISAR/i.test(reply) ? 'revisar' : 'aprovado';
    auditLogger.log('INDEP_REVIEW', 'review', 'info', { verdict, reviewer: connector.lastModelUsed });
    return { ok: true, verdict, review: reply, reviewer: connector.lastProviderUsed + '/' + connector.lastModelUsed };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  }
}

export default { independentReview };