/**
 * Veredito final do pipeline (Fase 4.3).
 *
 * Antes, `finalStatus` era fixado como 'success' no início da execução e o
 * pipeline declarava funcionalidades concluídas mesmo com testes falhando,
 * apontamentos críticos em aberto ou push bloqueado. Esta função deriva o
 * status APENAS de evidências reais coletadas durante a execução.
 *
 * Regras:
 *   - arquivo rejeitado pelo compilador oficial  -> failed
 *   - apontamento critical/error não resolvido   -> partial
 *   - geração de código falhou                   -> partial
 *   - push solicitado mas bloqueado na validação -> partial
 *   - demais casos                               -> success (avisos em `note`)
 */
export function deriveFinalStatus({
  failedTests = 0,
  unresolvedBlocking = [],
  codeGeneration = null,
  pushBlocked = false,
  pushBlockReason = null,
  unresolvedWarnings = 0
} = {}) {
  const codeGenFailed = Boolean(codeGeneration && codeGeneration.ok === false);

  if (failedTests > 0) {
    return {
      finalStatus: 'failed',
      failureReason: `${failedTests} arquivo(s) Luau rejeitado(s) pelo compilador oficial.`,
      note: null
    };
  }

  if (unresolvedBlocking.length > 0) {
    return {
      finalStatus: 'partial',
      failureReason: `${unresolvedBlocking.length} apontamento(s) crítico/erro permanecem sem correção.`,
      note: null
    };
  }

  if (codeGenFailed) {
    return {
      finalStatus: 'partial',
      failureReason: `Geração de código falhou: ${codeGeneration.error || 'erro desconhecido'}`,
      note: null
    };
  }

  if (pushBlocked) {
    return {
      finalStatus: 'partial',
      failureReason: pushBlockReason || 'Envio bloqueado na verificação de integridade.',
      note: null
    };
  }

  return {
    finalStatus: 'success',
    failureReason: null,
    note: unresolvedWarnings > 0
      ? `${unresolvedWarnings} aviso(s) pendente(s) sem impacto em compilação.`
      : null
  };
}

export default deriveFinalStatus;
