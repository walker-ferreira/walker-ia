/**
 * Resource Monitor (Fase 8.1 — P5 Otimização)
 *
 * Monitora consumo de recursos e processos filhos. Identifica orfaos
 * (processos Walker sem pai vivo) e gargalos (RAM/CPU alta). Fornece
 * limites para nao executar multiplos processos pesados simultaneos.
 */
import os from 'node:os';
import { execSync } from 'node:child_process';
import { detectHardwareSync, vramBudgetSync } from './hardware.js';

function getCpuLoad() {
  // On Windows, os.loadavg() returns [0,0,0], so use wmic
  if (os.platform() === 'win32') {
    try {
      const out = execSync('wmic cpu get loadpercentage /value', { encoding: 'utf-8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
      const match = out.match(/LoadPercentage=(\d+)/);
      if (match) return parseInt(match[1], 10);
    } catch {}
    return 0;
  }
  return os.loadavg()[0];
}

export function getResourceSnapshot() {
  const hw = detectHardwareSync();
  const vram = vramBudgetSync();
  const cpuLoad = getCpuLoad();
  const cpuCores = hw.cpu.cores || 1;
  // Normalize to percentage (loadAvg is per-core on Unix, total on Windows wmic)
  const cpuPct = os.platform() === 'win32' ? cpuLoad : Math.min(100, Math.round((cpuLoad / cpuCores) * 100));
  const gpu = hw.gpus?.[0] || { detected: false, name: 'Unknown', vramMB: 0, driverVersion: null };
  return {
    ram: { ...hw.ram, usedPct: hw.ram.usedPercent },
    cpu: { model: hw.cpu.model, cores: cpuCores, loadAvg: cpuLoad, loadPct: cpuPct },
    gpu,
    vram,
    freeMemGB: hw.ram.freeGB,
    pressure: hw.ram.usedPercent > 85 ? 'high' : (hw.ram.usedPercent > 70 ? 'medium' : 'low')
  };
}

/** Detecta processos node/python ativos (best-effort, Windows). */
export function listHeavyProcesses() {
  const procs = [];
  try {
    const out = execSync('powershell -NoProfile -Command "Get-Process node,python -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{N=\'MB\';E={[math]::Round($_.WorkingSet64/1MB,1)}} | ConvertTo-Json -Compress"', { encoding: 'utf-8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] });
    if (out && out.trim()) {
      const arr = JSON.parse(out);
      for (const p of (Array.isArray(arr) ? arr : [arr])) procs.push({ pid: p.Id, name: p.ProcessName, mb: p.MB });
    }
  } catch {}
  return procs;
}

/** Decide se pode iniciar mais um processo pesado (evita OOM). */
export function canStartHeavy() {
  const snap = getResourceSnapshot();
  const heavy = listHeavyProcesses().filter(p => p.mb > 200);
  // 8GB RAM: se livre < 1.5GB ou >1 pesado ativo, nao inicia outro.
  if (snap.freeMemGB < 1.5) return { ok: false, reason: `RAM livre ${snap.freeMemGB}GB < 1.5GB` };
  if (heavy.length >= 1) return { ok: false, reason: `${heavy.length} processo(s) pesado(s) ativo(s)` };
  return { ok: true, reason: 'recursos disponiveis' };
}

export default { getResourceSnapshot, listHeavyProcesses, canStartHeavy };