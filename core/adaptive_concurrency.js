/**
 * Adaptive Concurrency (Fase 8.0)
 *
 * Ajusta concorrência de agentes/tarefas ao hardware REAL:
 * - RAM livre baixa => reduz paralelismo (evita OOM; 7.71GB total, 0.94GB livre).
 * - VRAM => limita modelos locais.
 * - CPU cores => teto de workers.
 */
import { detectHardware, vramBudget } from './hardware.js';

export function adaptiveConcurrency() {
  const hw = detectHardware();
  const vram = vramBudget();
  const cores = hw.cpu.cores;
  // Base por CPU.
  let workers = Math.max(1, Math.floor(cores / 2));
  // Penaliza por RAM livre baixa.
  if (hw.ram.freeGB < 1.5) workers = Math.min(workers, 1);
  else if (hw.ram.freeGB < 3) workers = Math.min(workers, 2);
  // Teto por VRAM para modelos locais.
  const localLLMConcurrency = vram.canRunLocalLLM ? 1 : 0;
  return {
    workers,
    localLLMConcurrency,
    reason: `cpu=${cores} cores, ramLivre=${hw.ram.freeGB}GB, vramUsable=${vram.usableMB}MB`,
    hardware: hw
  };
}

export default { adaptiveConcurrency };