#!/usr/bin/env node

/**
 * WALKER IA — AGENTE AUTÔNOMO DE DESENVOLVIMENTO
 * Ponto de entrada CLI e servidor da Central de Controle
 */

// Carrega .env antes de qualquer conector (que lê process.env no topo).
import './core/config.js';

import { orchestrator } from './core/orchestrator.js';
import { startControlCenter } from './control_center/server.js';
import { getTokenPath } from './core/auth.js';

const args = process.argv.slice(2);

const FLAGS = new Set(['--server', '-s', '--push', '--help', '-h']);
const shouldPush = args.includes('--push');
const commandArgs = args.filter(arg => !FLAGS.has(arg));

function printHelp() {
  console.log(`
Uso:
  node index.js                        Inicia a Central de Controle (http://127.0.0.1:3750)
  node index.js --server               O mesmo que acima
  node index.js "seu comando"          Executa o pipeline localmente (sem push)
  node index.js "seu comando" --push   Executa e envia para branch + Pull Request no GitHub

Segurança:
  - O servidor escuta apenas em 127.0.0.1 por padrão (HOST configurável).
  - Todas as rotas /api exigem o token local (header X-Walker-Token).
  - Token salvo em: ${getTokenPath()}
  - Nenhuma alteração é enviada ao GitHub sem --push (CLI) ou confirmação na interface.
`);
}

async function main() {
  console.log(`
=============================================================
  ⚡ WALKER IA — AGENTE AUTÔNOMO DE DESENVOLVIMENTO ⚡
=============================================================
`);

  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }

  if (args.includes('--server') || args.includes('-s') || args.length === 0) {
    const port = process.env.PORT || 3750;
    await startControlCenter(port);
    console.log(`[WALKER IA] Central de Controle pronta em http://127.0.0.1:${port}`);
    console.log(`[WALKER IA] Token de acesso local: ${getTokenPath()}`);
    console.log(`[WALKER IA] Pressione Ctrl+C para encerrar ou envie comandos pela interface.`);
    return;
  }

  const command = commandArgs.join(' ');
  if (!command) {
    printHelp();
    return;
  }

  console.log(`[WALKER IA] Executando comando recebido: "${command}"`);
  console.log(`[WALKER IA] Push no GitHub: ${shouldPush ? 'AUTORIZADO (branch + PR)' : 'desativado (use --push para autorizar)'}\n`);

  try {
    const result = await orchestrator.runCommand(command, { pushToGithub: shouldPush });
    console.log('\n--- RELATÓRIO DE EXECUÇÃO DO WALKER IA ---');
    console.log(`Comando: ${result.command}`);
    console.log(`Duração: ${result.durationMs}ms`);
    console.log(`Etapas Concluídas: ${result.steps.length}`);
    if (result.fixesSummary) {
      console.log(`Correções Aplicadas: ${result.fixesSummary.appliedFixesCount}`);
    }
    if (result.testSummary) {
      console.log(`Testes: ${result.testSummary.passed}/${result.testSummary.total} aprovados`);
    }
    if (result.githubSummary) {
      console.log(`GitHub: ${result.githubSummary.summary}`);
    } else {
      console.log('GitHub: nenhum envio realizado nesta execução.');
    }
    if (result.deploySummary) {
      console.log(`Deploy: ${result.deploySummary.summary}`);
    }
    console.log('-----------------------------------------\n');
  } catch (err) {
    console.error(`[WALKER IA ERRO] Falha na execução: ${err.message}`);
    process.exit(1);
  }
}

main();
