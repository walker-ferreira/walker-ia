import fs from 'node:fs';
import path from 'node:path';

/**
 * Detector independente de falsos sucessos.
 * Verifica evidencias reais em disco, conteudo de arquivos, logs e respostas de provedores.
 */
export function verifyFileCreationClaim({ claimedSuccess, filePath, minBytes = 1, expectedSubstring = null }) {
  const issues = [];
  if (!claimedSuccess) {
    return { verified: false, falseSuccess: false, issues: ['Operação não declarou sucesso.'] };
  }
  if (!filePath || !fs.existsSync(filePath)) {
    issues.push(`Ferramenta retornou sucesso, mas arquivo não existe em disco: ${filePath || '(vazio)'}`);
  } else {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < minBytes) {
      issues.push(`Arquivo existe mas está vazio ou abaixo do mínimo (${stat.size} < ${minBytes} bytes): ${filePath}`);
    } else if (expectedSubstring) {
      const content = fs.readFileSync(filePath, 'utf-8');
      if (!content.includes(expectedSubstring)) {
        issues.push(`Arquivo não contém o conteúdo esperado ("${expectedSubstring}"): ${filePath}`);
      }
    }
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

export function verify3DModelClaim({ claimedSuccess, modelPath }) {
  const issues = [];
  if (!claimedSuccess) {
    return { verified: false, falseSuccess: false, issues: ['Geração 3D não declarou sucesso.'] };
  }
  if (!modelPath || !fs.existsSync(modelPath)) {
    issues.push(`Modelo 3D declarado como gerado, mas arquivo ausente: ${modelPath || '(vazio)'}`);
  } else {
    const ext = path.extname(modelPath).toLowerCase();
    const stat = fs.statSync(modelPath);
    if (stat.size < 16) {
      issues.push(`Arquivo 3D inválido (tamanho ${stat.size} bytes): ${modelPath}`);
    } else if (ext === '.obj') {
      const txt = fs.readFileSync(modelPath, 'utf-8');
      if (!/^v\s+-?\d/m.test(txt)) {
        issues.push(`Arquivo .obj sem vértices válidos: ${modelPath}`);
      }
    } else if (ext === '.glb') {
      const buf = fs.readFileSync(modelPath);
      if (buf.slice(0, 4).toString('ascii') !== 'glTF') {
        issues.push(`Arquivo .glb sem cabeçalho mágico glTF: ${modelPath}`);
      }
    } else if (ext === '.gltf') {
      try {
        const json = JSON.parse(fs.readFileSync(modelPath, 'utf-8'));
        if (!json.asset) issues.push(`Arquivo .gltf sem objeto "asset": ${modelPath}`);
      } catch {
        issues.push(`Arquivo .gltf com JSON inválido: ${modelPath}`);
      }
    }
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

export function verifyAgentExecutionClaim({ agentStatus, executedTasks = [], logs = [] }) {
  const issues = [];
  if (agentStatus === 'completed' || agentStatus === 'done' || agentStatus === 'success') {
    const hasTaskWork = Array.isArray(executedTasks) && executedTasks.length > 0;
    const hasLogs = Array.isArray(logs) && logs.length > 0;
    if (!hasTaskWork && !hasLogs) {
      issues.push('Agente marcado como concluído sem nenhuma tarefa executada ou registro em log.');
    }
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

export function verifyCodeFixClaim({ claimedFixed, beforeContent, afterContent, filePath }) {
  const issues = [];
  if (!claimedFixed) {
    return { verified: false, falseSuccess: false, issues: ['Correção não declarada.'] };
  }
  if (beforeContent === afterContent) {
    issues.push(`Resposta afirmou correção de código em ${filePath || 'arquivo'}, mas conteúdo permaneceu idêntico.`);
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

export function verifyTestClaim({ declaredPassed, testsRun = 0, assertions = 0 }) {
  const issues = [];
  if (declaredPassed && (testsRun <= 0 || assertions <= 0)) {
    issues.push(`Teste declarado aprovado sem execução real (testsRun=${testsRun}, assertions=${assertions}).`);
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

export function verifyProviderClaim({ listedAvailable, callAttempts = 0, callSuccesses = 0 }) {
  const issues = [];
  if (listedAvailable && callAttempts > 0 && callSuccesses === 0) {
    issues.push(`Provedor marcado como disponível, mas 100% das chamadas falharam (${callAttempts}/${callAttempts}).`);
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

export function verifyFinalResponseClaim({ executionEnded, finalResponse }) {
  const issues = [];
  if (executionEnded && (!finalResponse || !String(finalResponse).trim())) {
    issues.push('Execução encerrada sem resposta final válida.');
  }
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0,
    issues
  };
}

/**
 * Validação de diagnóstico de subsistema - verifica se a declaração de "funcional"
 * é respaldada por evidência real de testes executados.
 */
export function verifyDiagnosticClaim({ subsystemName, declaredStatus, evidence = null }) {
  const issues = [];
  
  if (declaredStatus === 'funcional') {
    // Para status "funcional", exige evidência de testes reais
    if (!evidence) {
      issues.push(`Subsistema "${subsystemName}" declarado como funcional mas sem objeto de evidência.`);
    } else {
      // Verifica se há testes e se passaram
      const tests = evidence.tests;
      if (!tests || !Array.isArray(tests) || tests.length === 0) {
        issues.push(`Subsistema "${subsystemName}" funcional mas sem testes de validação executados.`);
      } else {
        const passedTests = tests.filter(t => t.verified === true).length;
        if (passedTests === 0) {
          issues.push(`Subsistema "${subsystemName}" funcional mas 0/${tests.length} testes passaram.`);
        } else if (passedTests < tests.length) {
          issues.push(`Subsistema "${subsystemName}" funcional mas apenas ${passedTests}/${tests.length} testes passaram.`);
        }
      }
      
      // Verifica se o campo verified está explicitamente true
      if (evidence.verified !== true) {
        issues.push(`Subsistema "${subsystemName}" funcional mas evidence.verified !== true.`);
      }
    }
  } else if (declaredStatus === 'degradado') {
    // Degradado é aceitável com evidência parcial
    if (evidence?.tests) {
      const passedTests = evidence.tests.filter(t => t.verified === true).length;
      if (passedTests === 0 && evidence.tests.length > 0) {
        issues.push(`Subsistema "${subsystemName}" degradado mas nenhum teste passou.`);
      }
    }
  }
  // falha, indisponível, não testado, não configurado não geram falso sucesso
  
  return {
    verified: issues.length === 0,
    falseSuccess: issues.length > 0 && declaredStatus === 'funcional',
    issues
  };
}

export function evaluateFalseSuccessBatch(checks = []) {
  const allIssues = [];
  for (const c of checks) {
    if (c?.falseSuccess) {
      allIssues.push(...(c.issues || []));
    }
  }
  return {
    totalChecks: checks.length,
    falseSuccessCount: checks.filter(c => c?.falseSuccess).length,
    issues: allIssues
  };
}
