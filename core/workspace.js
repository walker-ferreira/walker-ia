import path from 'node:path';

/**
 * Resolve a raiz do workspace de dados (memória compartilhada, task queue).
 *
 * Ordem de precedência:
 *   1. valor explícito (ex.: options.workspaceRoot)
 *   2. WALKER_WORKSPACE_ROOT (isolamento de testes / deploy)
 *   3. <cwd>/data/workspace
 *
 * O valor é resolvido em tempo de execução (não no import), então testes
 * podem apontar para um diretório temporário sem tocar no estado real do
 * usuário.
 */
export function resolveWorkspaceRoot(explicit) {
  if (explicit) return explicit;
  if (process.env.WALKER_WORKSPACE_ROOT) return path.resolve(process.env.WALKER_WORKSPACE_ROOT);
  return path.join(process.cwd(), 'data', 'workspace');
}

export default resolveWorkspaceRoot;
