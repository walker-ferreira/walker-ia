/**
 * Luau Static Analyzer & Linter
 * Analisador estático puro em JavaScript/Node para Luau (sem depender do Roblox Studio).
 *
 * IMPORTANTE (Fase 4.3): a análise heurística abaixo é APENAS um complemento
 * rápido. Ela não substitui o compilador real do Luau — por isso aprovava
 * arquivos com erros de sintaxe (ex.: identificadores com acento "Épico").
 * Use `LuauAnalyzer.analyzeOfficial()` para validação com a ferramenta oficial.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const execFileAsync = promisify(execFile);

/**
 * Fase 4.4 — ambiente Roblox para o compilador oficial.
 *
 * O `luau-analyze` não conhece os globais do Roblox; sem isto, todo script
 * Roblox válido falha com "Unknown global 'game'". Este preâmbulo declara os
 * globais como `any` NO MESMO chunk, então a análise oficial volta a validar
 * sintaxe, escopo e tipos locais de verdade. A API do Roblox em si continua
 * sem assinaturas inventadas (não fingimos tipos que não temos).
 */
const ROBLOX_ENV_NAMES = [
  'game', 'workspace', 'script', 'shared', '_G', 'plugin',
  'Instance', 'Color3', 'ColorSequence', 'NumberSequence', 'NumberRange',
  'UDim', 'UDim2', 'Vector2', 'Vector3', 'CFrame', 'Ray', 'Region3', 'Rect',
  'TweenInfo', 'BrickColor', 'Random', 'DateTime', 'Enum', 'Font',
  'PhysicalProperties', 'OverlapParams', 'RaycastParams', 'CatalogSearchParams',
  'Path2D', 'task', 'typeof', 'tick', 'time', 'warn', 'wait', 'delay', 'spawn',
  'settings', 'require'
];

const ROBLOX_CLASS_TYPES = [
  'Instance', 'DataModel', 'Player', 'Players', 'Humanoid', 'BasePart', 'Part',
  'Model', 'Folder', 'RemoteEvent', 'RemoteFunction', 'BindableEvent',
  'BindableFunction', 'ScreenGui', 'Frame', 'TextLabel', 'TextButton',
  'ImageLabel', 'ImageButton', 'ScrollingFrame', 'UIListLayout', 'UIGridLayout',
  'Camera', 'Workspace', 'Sound', 'Animation', 'AnimationTrack', 'Tool',
  'DataStoreService', 'HttpService', 'RunService', 'TweenService', 'EnumItem'
];

const ROBLOX_ENV_LINES = [
  '--!strict',
  '-- [Walker IA] ambiente Roblox para análise oficial (CI)',
  ...ROBLOX_ENV_NAMES.map(name => `local ${name}: any = nil`),
  ...ROBLOX_CLASS_TYPES.map(name => `type ${name} = any`),
  `local _walker_env = { ${ROBLOX_ENV_NAMES.join(', ')} }`
];

export const ROBLOX_ENV_PREAMBLE = ROBLOX_ENV_LINES.join('\n');
export const ROBLOX_ENV_PREAMBLE_LINES = ROBLOX_ENV_LINES.length;


/**
 * Resolve o executável oficial `luau-analyze` (luau-lang/luau).
 * Ordem: variável de ambiente -> WalkerTools/bin -> PATH.
 */
export function resolveLuauAnalyzer() {
  const explicit = process.env.LUAU_ANALYZE_PATH;
  if (explicit && fs.existsSync(explicit)) return explicit;

  const candidates = [];
  if (process.platform === 'win32') {
    candidates.push(path.join(os.homedir(), 'AppData', 'Local', 'WalkerTools', 'bin', 'luau-analyze.exe'));
  } else {
    candidates.push('/usr/local/bin/luau-analyze', '/usr/bin/luau-analyze');
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'luau-analyze'; // fallback: PATH do sistema
}

/**
 * Executa o analisador oficial do Luau sobre o conteúdo em memória.
 * Retorna { available, source, issues, exitCode, raw }.
 *
 * Critério de severidade:
 *   - SyntaxError  -> error   (bloqueia: o código não compila)
 *   - demais       -> warning (tipo/lint: reportados, não bloqueiam build)
 */
export async function runOfficialLuauAnalysis(code, filename = 'script.luau', { robloxEnv = true } = {}) {
  const bin = resolveLuauAnalyzer();
  const tmpFile = path.join(os.tmpdir(), `walker_luau_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.luau`);

  try {
    const preamble = robloxEnv ? `${ROBLOX_ENV_PREAMBLE}\n` : '';
    const lineOffset = robloxEnv ? ROBLOX_ENV_PREAMBLE_LINES : 0;
    let userCode = String(code ?? '');
    if (robloxEnv) {
      // O preâmbulo já ativa --!strict; manter o directive do usuário geraria
      // apenas um aviso de "diretive ignorada". Preservamos a linha.
      userCode = userCode.replace(/^(\s*)--!\s*(strict|nonstrict)\s*$/m, '$1-- (modo strict aplicado pelo analisador)');
    }
    fs.writeFileSync(tmpFile, preamble + userCode, 'utf-8');

    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    try {
      const res = await execFileAsync(bin, ['--mode=strict', tmpFile], {
        timeout: 30_000,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024
      });
      stdout = res.stdout || '';
      stderr = res.stderr || '';
      exitCode = 0;
    } catch (err) {
      // luau-analyze retorna exit code 1 quando encontra problemas
      stdout = err.stdout || '';
      stderr = err.stderr || '';
      exitCode = typeof err.code === 'number' ? err.code : 1;
      // Binário inexistente (ENOENT) => ferramenta indisponível
      if (err.code === 'ENOENT' || err.errno === -2) {
        return { available: false, source: 'official', issues: [], exitCode: null, raw: '', reason: 'luau-analyze não encontrado' };
      }
    }

    const combined = `${stderr}\n${stdout}`;
    const issues = [];
    const lineRe = /^(.*?)\((\d+),(\d+)\):\s*([A-Za-z]+):\s*(.*)$/;

    for (const rawLine of combined.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const m = line.match(lineRe);
      if (!m) continue;
      const [, , lineStr, , kind, message] = m;
      const mappedLine = Number(lineStr) - lineOffset;
      // Erros do preâmbulo (não do código do usuário) não são atribuídos ao arquivo.
      if (mappedLine < 1) continue;
      const severity = kind === 'SyntaxError' ? 'error' : 'warning';
      issues.push({
        severity,
        line: mappedLine,
        file: filename,
        code: `OFFICIAL_${kind.toUpperCase()}`,
        message: `[luau-analyze] ${message}`,
        fixSuggestion: kind === 'SyntaxError'
          ? 'Erro de sintaxe real detectado pelo compilador oficial do Luau. Corrija a sintaxe indicada.'
          : `Aviso do analisador oficial (${kind}).`
      });
    }

    return {
      available: true,
      source: 'official',
      environment: robloxEnv ? 'roblox' : 'plain',
      issues,
      exitCode,
      hasSyntaxError: issues.some(i => i.severity === 'error'),
      raw: combined.trim().slice(0, 4000)
    };
  } finally {
    try { fs.rmSync(tmpFile, { force: true }); } catch {}
  }
}

export class LuauAnalyzer {
  static analyze(code, filename = 'script.luau') {
    const issues = [];
    const lines = code.split('\n');

    let blockDepth = 0;
    const blockStack = [];
    // Fase 4.3: profundidade de tabelas ({...}). Chaves de tabela como
    // `SyncPlayerData = "x"` dentro de `return { ... }` NÃO são atribuições
    // globais — antes a heurística as marcava (falso positivo).
    let braceDepth = 0;

    lines.forEach((rawLine, index) => {
      const lineNum = index + 1;
      const line = rawLine.trim();

      // Atualiza a profundidade de chaves ANTES de qualquer `return` precoce.
      const strippedForBraces = rawLine
        .replace(/--[^\n]*/g, '')
        .replace(/"(?:[^"\\]|\\.)*"/g, '""')
        .replace(/'(?:[^'\\]|\\.)*'/g, "''");
      const insideTableAtStart = braceDepth > 0;
      for (const ch of strippedForBraces) {
        if (ch === '{') braceDepth++;
        else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      }

      // Ignora linhas vazias e comentários puros
      if (!line || line.startsWith('--')) return;

      // 1. Detecção de Loops sem yield (task.wait)
      if (line.match(/^while\s+true\s+do/i) || line.match(/^while\s+1\s+do/i)) {
        // Verifica se há task.wait() nas próximas 5 linhas
        const nextLines = lines.slice(index + 1, index + 6).join(' ');
        if (!nextLines.includes('task.wait') && !nextLines.includes('wait(')) {
          issues.push({
            severity: 'error',
            line: lineNum,
            file: filename,
            code: 'LUAU_INFINITE_LOOP',
            message: 'Loop "while true do" sem "task.wait()" detectado. Isso travará o thread do servidor/cliente.',
            fixSuggestion: 'Adicione task.wait() no corpo do loop.'
          });
        }
      }

      // 2. Detecção de chamada DataStore desprotegida (sem pcall)
      if ((line.includes(':GetAsync(') || line.includes(':SetAsync(') || line.includes(':UpdateAsync(')) && !line.includes('pcall')) {
        // Verifica se está dentro de um pcall recente
        const prevLines = lines.slice(Math.max(0, index - 5), index).join(' ');
        if (!prevLines.includes('pcall')) {
          issues.push({
            severity: 'warning',
            line: lineNum,
            file: filename,
            code: 'ROBLOX_DATASTORE_NO_PCALL',
            message: 'Chamada à DataStore API sem envelopamento em pcall. Falhas de rede podem quebrar a execução.',
            fixSuggestion: 'Envolva a chamada em local success, result = pcall(function() ... end)'
          });
        }
      }

      // 3. Detecção de variáveis globais acidentais (vazamento de escopo)
      const globalVarMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*[^=]/);
      if (globalVarMatch && !insideTableAtStart) {
        const varName = globalVarMatch[1];
        if (!['local', 'function', 'return', 'if', 'for', 'while', 'repeat'].includes(varName) &&
            !line.startsWith('self.') && !line.includes('.')) {
          issues.push({
            severity: 'warning',
            line: lineNum,
            file: filename,
            code: 'LUAU_GLOBAL_LEAK',
            message: `Atribuição à variável global '${varName}' sem 'local'. Pode causar colisões de escopo.`,
            fixSuggestion: `Use 'local ${line}' se for uma variável de escopo local.`
          });
        }
      }

      // 4. Detecção de APIs obsoletas do Roblox
      if (line.includes(':connect(')) {
        issues.push({
          severity: 'warning',
          line: lineNum,
          file: filename,
          code: 'ROBLOX_DEPRECATED_CONNECT',
          message: 'Uso de ":connect()" em minúsculas está obsoleto no Roblox Luau.',
          fixSuggestion: 'Substitua ":connect(" por ":Connect("'
        });
      }

      if (line.includes('spawn(')) {
        issues.push({
          severity: 'warning',
          line: lineNum,
          file: filename,
          code: 'ROBLOX_DEPRECATED_SPAWN',
          message: 'A função legada "spawn()" possui throttling de 2 frames.',
          fixSuggestion: 'Substitua por "task.spawn()"'
        });
      }

      // 5. Rastreamento de Blocos Abertos/Fechados
      const lineWithoutStrings = line.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''");
      const forWhileMatch = lineWithoutStrings.match(/\b(for|while)\b.*\bdo\b/);
      let opensBlock = null;
      if (forWhileMatch) {
        opensBlock = [forWhileMatch[1]];
      } else if (/^elseif\b/i.test(lineWithoutStrings) || /^else\b/i.test(lineWithoutStrings)) {
        opensBlock = null;
      } else {
        opensBlock = lineWithoutStrings.match(/\b(function|then|do|repeat)\b/);
      }
      const closesBlock = lineWithoutStrings.match(/\b(end|until)\b/);

      if (opensBlock && !line.includes('end') && !line.match(/^function\s+.*\bend\b/)) {
        blockDepth++;
        blockStack.push({ line: lineNum, keyword: opensBlock[0] });
      }
      if (closesBlock) {
        blockDepth = Math.max(0, blockDepth - 1);
        if (blockStack.length > 0) blockStack.pop();
      }
    });

    // 6. Bloco não fechado no final do arquivo
    if (blockDepth > 0) {
      const last = blockStack[blockStack.length - 1] || { line: lines.length, keyword: 'bloco' };
      issues.push({
        severity: 'error',
        line: last.line,
        file: filename,
        code: 'LUAU_UNCLOSED_BLOCK',
        message: `Bloco iniciado com '${last.keyword}' na linha ${last.line} não foi finalizado com 'end'.`,
        fixSuggestion: 'Adicione "end" para fechar a instrução.'
      });
    }

    return {
      filename,
      valid: issues.filter(i => i.severity === 'error').length === 0,
      totalIssues: issues.length,
      errors: issues.filter(i => i.severity === 'error'),
      warnings: issues.filter(i => i.severity === 'warning'),
      issues
    };
  }

  /**
   * Validação completa: heurística local + ferramenta oficial `luau-analyze`.
   * A ferramenta oficial tem precedência para severidade de sintaxe —
   * se o compilador real rejeitar o arquivo, `valid` é false.
   * Retorna Promise (a análise oficial é assíncrona).
   */
  static async analyzeOfficial(code, filename = 'script.luau') {
    const heuristic = LuauAnalyzer.analyze(code, filename);
    const official = await runOfficialLuauAnalysis(code, filename);

    if (!official.available) {
      return {
        ...heuristic,
        source: 'heuristic-only',
        officialAvailable: false,
        officialReason: official.reason || 'Ferramenta oficial indisponível.'
      };
    }

    // Merge: erros oficiais (SyntaxError) SEMPRE entram — o compilador real
    // tem precedência. Avisos oficiais são deduplicados contra issues
    // heurísticas já existentes na mesma linha.
    const heuristicWarnKeys = new Set(
      heuristic.issues.filter(i => i.severity !== 'error').map(i => `${i.line}:${i.message}`)
    );
    const officialErrors = official.issues.filter(i => i.severity === 'error');
    const officialWarns = official.issues.filter(
      i => i.severity !== 'error' && !heuristicWarnKeys.has(`${i.line}:${i.message}`)
    );
    const merged = [...heuristic.issues, ...officialErrors, ...officialWarns];
    const errors = merged.filter(i => i.severity === 'error');
    const warnings = merged.filter(i => i.severity === 'warning');

    return {
      filename,
      valid: errors.length === 0,
      source: 'official+heuristic',
      officialAvailable: true,
      officialExitCode: official.exitCode,
      hasSyntaxError: official.hasSyntaxError,
      totalIssues: merged.length,
      errors,
      warnings,
      issues: merged
    };
  }

  static applyAutoFixes(code, issues) {
    let fixedCode = code;

    // Correções automáticas determinísticas
    for (const issue of issues) {
      if (issue.code === 'ROBLOX_DEPRECATED_CONNECT') {
        fixedCode = fixedCode.replace(/:connect\(/g, ':Connect(');
      }
      if (issue.code === 'ROBLOX_DEPRECATED_SPAWN') {
        fixedCode = fixedCode.replace(/\bspawn\(/g, 'task.spawn(');
      }
      if (issue.code === 'LUAU_UNCLOSED_BLOCK') {
        fixedCode = fixedCode.trimEnd() + '\nend\n';
      }
      if (issue.code === 'LUAU_INFINITE_LOOP') {
        fixedCode = fixedCode.replace(/(while\s+true\s+do)/gi, '$1\n    task.wait()');
      }
      // Fase 4.3: o compilador oficial pede "prefix with '_' to silence" para
      // variáveis locais não usadas (LocalUnused). Aplicar essa correção é a
      // forma determinística e segura de executar a correção solicitada —
      // renomear a declaração preserva efeitos colaterais do inicializador.
      if (issue.code === 'OFFICIAL_LOCALUNUSED') {
        const m = /Variable '([A-Za-z_][A-Za-z0-9_]*)' is never used/.exec(issue.message || '');
        if (m && !m[1].startsWith('_')) {
          const varName = m[1];
          fixedCode = fixedCode.replace(
            new RegExp(`(\\blocal\\s+)${varName}\\b`),
            `$1_${varName}`
          );
        }
      }
    }

    // Fase 4.3: fecha parênteses deixados em aberto (ex.: `Connect(function(...`
    // sem ')' final). Sem isso o fix_agent aplicava correção PARCIAL e o
    // compilador oficial rejeitava o arquivo mesmo após o "fix".
    fixedCode = LuauAnalyzer.balanceParens(fixedCode);

    return fixedCode;
  }

  /**
   * Anexa ')' para cada parêntese de abertura sem fechamento.
   * Ignora strings e comentários para não contar parênteses literais.
   */
  static balanceParens(code) {
    const stripped = String(code)
      .replace(/--[^\n]*/g, '')
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''");

    let open = 0;
    for (const ch of stripped) {
      if (ch === '(') open++;
      else if (ch === ')') open = Math.max(0, open - 1);
    }

    if (open > 0) {
      return code.trimEnd() + ')'.repeat(open) + '\n';
    }
    return code;
  }
}
