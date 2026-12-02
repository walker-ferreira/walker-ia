import { isSafeRepoPath } from '../connectors/github_connector.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

const CHANGE_SCHEMA = `{
  "summary": "string",
  "files": [
    { "path": "caminho/relativo.ext", "action": "create|edit|delete", "content": "conteúdo completo do arquivo (para create/edit)", "reason": "string" }
  ]
}`;

function selectRelevantFiles(contextFiles, command) {
  const files = contextFiles || [];
  if (files.length <= 20) return files;
  const terms = String(command || '').toLowerCase().split(/\s+/).filter(w => w.length > 3);
  const scored = files.map(f => {
    let score = 0;
    const p = (f.path || '').toLowerCase();
    for (const term of terms) if (p.includes(term)) score += 3;
    if (/\.(luau|lua|js|ts|py|json|md)$/.test(p)) score += 1;
    return { f, score };
  }).sort((a, b) => b.score - a.score);
  return scored.slice(0, 20).map(x => x.f);
}

function validateChanges(changes) {
  const errors = [];
  if (!changes || typeof changes !== 'object') return { ok: false, errors: ['Resposta não é objeto.'] };
  if (typeof changes.summary !== 'string') errors.push('summary ausente.');
  if (!Array.isArray(changes.files)) errors.push('files deve ser array.');
  const safe = [];
  if (Array.isArray(changes.files)) {
    for (const f of changes.files) {
      if (!f || typeof f !== 'object') { errors.push('arquivo inválido.'); continue; }
      if (!['create', 'edit', 'delete'].includes(f.action)) { errors.push(`action inválida: ${f.action}`); continue; }
      if (typeof f.path !== 'string' || !isSafeRepoPath(f.path)) { errors.push(`caminho inseguro: ${f.path}`); continue; }
      if (f.action !== 'delete' && typeof f.content !== 'string') { errors.push(`content ausente para ${f.path}`); continue; }
      safe.push(f);
    }
  }
  return { ok: errors.length === 0, errors, safe };
}

export async function generateCodeChanges({ command, intent, plan, contextFiles = [], ai, toolRegistry, maxAttempts = 2 }) {
  const relevant = selectRelevantFiles(contextFiles, command);
  const contextSummary = relevant.map(f => `### ${f.path}\n${(f.content || '').slice(0, 4000)}`).join('\n\n') || 'Nenhum arquivo no contexto.';

  const systemPrompt = [
    'Você é o WALKER IA, engenheiro de software autônomo.',
    'Gere alterações reais de código em JSON válido, conforme o esquema.',
    'REGRA ABSOLUTA: nunca instrua a abrir o Roblox Studio.',
    'Use apenas caminhos relativos seguros dentro do workspace.',
    'Para arquivos Luau, use --!strict e tipagem.',
    'Não inclua markdown fora do JSON.'
  ].join(' ');

  let attempt = 0;
  let lastErrors = [];
  let applied = [];
  let validation = null;

  while (attempt < maxAttempts) {
    attempt += 1;
    const prompt = [
      `Comando: ${String(command).slice(0, 8000)}`,
      `Intenção: ${intent?.intent || 'unknown'}`,
      plan?.plan ? `Plano: ${JSON.stringify(plan.plan).slice(0, 6000)}` : '',
      `Arquivos relevantes:\n${contextSummary}`,
      lastErrors.length ? `Erros da tentativa anterior a corrigir:\n${lastErrors.join('\n')}` : '',
      '',
      'Responda APENAS com JSON válido no esquema.'
    ].filter(Boolean).join('\n');

    const res = await ai.generateJson({
      prompt,
      systemPrompt,
      temperature: 0.15,
      mode: intent?.mode || 'PRO',
      taskHint: 'geração de código',
      schemaHint: CHANGE_SCHEMA,
      maxTokens: 8192
    });

    if (!res.ok) {
      lastErrors = [res.error || 'Resposta não é JSON.'];
      if (attempt >= maxAttempts) {
        return { ok: false, error: lastErrors.join('; '), attempts: attempt, applied, validation };
      }
      continue;
    }

    const v = validateChanges(res.data);
    if (!v.ok) {
      lastErrors = v.errors;
      if (attempt >= maxAttempts) {
        return { ok: false, error: v.errors.join('; '), attempts: attempt, applied, validation, raw: res.raw };
      }
      continue;
    }

    // Apply changes
    applied = [];
    const applyErrors = [];
    for (const f of v.safe) {
      try {
        if (f.action === 'delete') {
          // not supported by tool registry delete; skip
          applyErrors.push(`delete não suportado: ${f.path}`);
          continue;
        }
        if (f.action === 'edit') {
          // try edit_file if file exists, else write
          const r = await toolRegistry.execute('read_file', { path: f.path });
          if (r.ok) {
            // We don't have oldString; fall back to write_file (full replace)
            await toolRegistry.execute('write_file', { path: f.path, content: f.content });
          } else {
            await toolRegistry.execute('write_file', { path: f.path, content: f.content });
          }
        } else {
          await toolRegistry.execute('write_file', { path: f.path, content: f.content });
        }
        applied.push({ path: f.path, action: f.action, reason: f.reason });
      } catch (err) {
        applyErrors.push(`${f.path}: ${err.message}`);
      }
    }

    if (applyErrors.length > 0) {
      lastErrors = applyErrors;
      if (attempt >= maxAttempts) {
        return { ok: false, error: applyErrors.join('; '), attempts: attempt, applied, validation };
      }
      continue;
    }

    // Validation: Luau analysis for .luau files
    // Fase 4.3: usa o compilador oficial (luau-analyze) além da heurística.
    const luauIssues = [];
    for (const f of v.safe) {
      if (f.path.endsWith('.luau') || f.path.endsWith('.lua')) {
        const result = await LuauAnalyzer.analyzeOfficial(f.content, f.path);
        const issues = result.issues || [];
        for (const issue of issues) {
          if (issue.severity === 'error') luauIssues.push(`${f.path}: ${issue.code} - ${issue.message}`);
        }
        if (result.officialAvailable === false) {
          // Ferramenta oficial ausente: apenas aviso (a heurística continua ativa).
          console.warn(`[code_generator] ${f.path}: ${result.officialReason || 'luau-analyze indisponível'} — usando análise heurística.`);
        }
      }
    }

    // Run tests if available
    let testResult = null;
    try {
      const tr = await toolRegistry.execute('run_tests', {});
      if (tr.ok) testResult = tr.result;
    } catch {}

    validation = { luauErrors: luauIssues, tests: testResult };

    const hasErrors = luauIssues.length > 0 || (testResult && testResult.exitCode !== 0);
    if (hasErrors) {
      lastErrors = [
        ...luauIssues,
        testResult && testResult.exitCode !== 0 ? `Testes falharam: ${(testResult.stderr || '').slice(0, 500)}` : ''
      ].filter(Boolean);
      if (attempt >= maxAttempts) {
        return { ok: false, error: lastErrors.join('; '), attempts: attempt, applied, validation, summary: res.data.summary };
      }
      continue;
    }

    return { ok: true, attempts: attempt, applied, validation, summary: res.data.summary, files: v.safe };
  }

  return { ok: false, error: 'Falha após tentativas.', attempts: maxAttempts, applied, validation };
}

export default { generateCodeChanges };
