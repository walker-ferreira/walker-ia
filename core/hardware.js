/**
 * Hardware Detector (Fase 8.0)
 *
 * Detecta CPU, RAM, GPU e VRAM REAIS. Usa nvidia-smi quando disponível
 * (RTX 3050 6GB), senão fallback. Fornece orçamento de concorrência e
 * limites de VRAM para não carregar modelos pesados incompatíveis.
 */
import os from 'node:os';
import { execSync } from 'node:child_process';

let _gpuCache = null;

export function detectGPU() {
  if (_gpuCache) return _gpuCache;
  const gpus = [];
  // nvidia-smi (NVIDIA)
  try {
    const out = execSync('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader', { encoding: 'utf-8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
    for (const line of out.trim().split('\n')) {
      const [name, mem] = line.split(',').map(s => s.trim());
      const vramMB = parseInt(mem, 10);
      gpus.push({ vendor: 'nvidia', name, vramMB: Number.isFinite(vramMB) ? vramMB : null });
    }
  } catch {}
  // WMI fallback (Windows)
  if (gpus.length === 0) {
    try {
      const out = execSync('powershell -NoProfile -Command "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name"', { encoding: 'utf-8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] });
      for (const name of out.trim().split('\n').map(s => s.trim()).filter(Boolean)) {
        gpus.push({ vendor: 'generic', name, vramMB: null });
      }
    } catch {}
  }
  _gpuCache = gpus;
  return gpus;
}

export function detectHardware() {
  const totalMemGB = os.totalmem() / 1024 / 1024 / 1024;
  const freeMemGB = os.freemem() / 1024 / 1024 / 1024;
  const cpus = os.cpus();
  const gpus = detectGPU();
  const primaryGPU = gpus.find(g => g.vendor === 'nvidia') || gpus[0] || null;
  return {
    cpu: { model: cpus[0]?.model || 'desconhecido', cores: cpus.length },
    ram: { totalGB: +totalMemGB.toFixed(2), freeGB: +freeMemGB.toFixed(2), usedPct: Math.round((1 - os.freemem() / os.totalmem()) * 100) },
    gpu: primaryGPU,
    gpus,
    platform: process.platform,
    arch: process.arch
  };
}

/** Orçamento de VRAM para modelos locais (evita OOM na RTX 3050 6GB). */
export function vramBudget() {
  const gpu = detectGPU().find(g => g.vendor === 'nvidia') || detectGPU()[0];
  const vramMB = gpu?.vramMB || 0;
  // Reserva 1GB para o SO; nunca aloca > 80% da VRAM.
  const usableMB = vramMB > 0 ? Math.max(0, Math.floor(vramMB * 0.8) - 1024) : 0;
  return { vramMB, usableMB, canRunLocalLLM: usableMB >= 2048 };
}

export default { detectGPU, detectHardware, vramBudget };