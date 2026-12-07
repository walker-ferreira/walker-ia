import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

function readGpuMetrics() {
  try {
    const out = execFileSync(
      'nvidia-smi',
      ['--query-gpu=name,memory.used,memory.total,utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits'],
      { stdio: 'pipe', timeout: 3000 }
    ).toString('utf-8').trim();
    if (!out) return null;
    const [name, usedMB, totalMB, utilPct, tempC] = out.split(',').map(s => s.trim());
    return {
      name,
      vramUsedMB: Number(usedMB),
      vramTotalMB: Number(totalMB),
      gpuUtilPct: Number(utilPct),
      temperatureC: Number(tempC)
    };
  } catch {
    return null;
  }
}

function measureDirSize(dirPath) {
  if (!fs.existsSync(dirPath)) return { files: 0, bytes: 0 };
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else {
        files++;
        bytes += fs.statSync(full).size;
      }
    }
  };
  try { walk(dirPath); } catch {}
  return { files, bytes };
}

function countNodeProcesses() {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq node.exe', '/FO', 'CSV', '/NH'], { stdio: 'pipe', timeout: 3000 }).toString('utf-8');
      return out.split('\n').filter(l => l.toLowerCase().includes('node.exe')).length;
    }
    const out = execFileSync('pgrep', ['-c', 'node'], { stdio: 'pipe', timeout: 3000 }).toString('utf-8').trim();
    return Number(out) || 1;
  } catch {
    return null;
  }
}

export async function collectPerformanceMetrics({
  rootDir = process.cwd(),
  baseUrl = process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750',
  token = process.env.WALKER_TOKEN || process.env.WALKER_AUTH_TOKEN || ''
} = {}) {
  const mem = process.memoryUsage();
  const totalRamBytes = os.totalmem();
  const freeRamBytes = os.freemem();
  const usedRamBytes = totalRamBytes - freeRamBytes;
  const systemRamUsedPct = Math.round((usedRamBytes / totalRamBytes) * 1000) / 10;

  let apiLatencyMs = null;
  let serverResources = null;
  try {
    const t0 = performance.now();
    const headers = token ? { 'X-Walker-Token': token } : {};
    const res = await fetch(`${baseUrl}/api/resources`, { headers, signal: AbortSignal.timeout(4000) });
    apiLatencyMs = Math.round(performance.now() - t0);
    if (res.ok) serverResources = await res.json();
  } catch {
    apiLatencyMs = null;
  }

  const gpu = readGpuMetrics() || serverResources?.snapshot?.gpu || null;
  const historyDir = path.join(rootDir, 'data', 'conversations');
  const historyStats = measureDirSize(historyDir);
  const nodeProcessCount = countNodeProcesses();
  const loadAvg = os.loadavg();

  const bottlenecks = [];
  if (totalRamBytes <= 8.5 * 1024 ** 3 && systemRamUsedPct > 80) {
    bottlenecks.push({
      severity: 'high',
      area: 'RAM (8 GB Target)',
      detail: `Uso de RAM do sistema em ${systemRamUsedPct}% — próximo do limite em notebooks de 8 GB.`,
      recommendation: 'Manter lazy loading de Monaco/Three.js/xterm e evitar múltiplos builds Vite simultâneos.'
    });
  }
  if (nodeProcessCount !== null && nodeProcessCount > 4) {
    bottlenecks.push({
      severity: 'medium',
      area: 'Processos Node',
      detail: `${nodeProcessCount} processos node ativos simultaneamente.`,
      recommendation: 'Verificar processos órfãos do servidor ou Vite via WALKER_REPAIR.bat.'
    });
  }
  if (historyStats.bytes > 20 * 1024 * 1024) {
    bottlenecks.push({
      severity: 'medium',
      area: 'Crescimento do Histórico',
      detail: `Histórico de conversas atingiu ${(historyStats.bytes / 1024 / 1024).toFixed(1)} MB (${historyStats.files} arquivos).`,
      recommendation: 'Arquivar sessões antigas para preservar velocidade de indexação.'
    });
  }

  return {
    collectedAt: new Date().toISOString(),
    targetProfile: {
      model: 'Acer Nitro V15',
      cpu: 'Intel Core i5-13420H',
      gpu: 'NVIDIA RTX 3050 6 GB',
      ram: '8 GB RAM',
      os: 'Windows 11'
    },
    host: {
      platform: process.platform,
      arch: process.arch,
      cpuModel: os.cpus()[0]?.model || null,
      cpuThreads: os.cpus().length,
      loadAvg1m: typeof loadAvg[0] === 'number' ? Math.round(loadAvg[0] * 100) / 100 : null,
      totalRamGB: +(totalRamBytes / 1024 ** 3).toFixed(2),
      freeRamGB: +(freeRamBytes / 1024 ** 3).toFixed(2),
      systemRamUsedPct
    },
    walkerProcess: { // compatibility name; these are the diagnostic CLI process metrics
      scope: 'diagnostic-cli',
      rssMB: +(mem.rss / 1024 / 1024).toFixed(2),
      heapUsedMB: +(mem.heapUsed / 1024 / 1024).toFixed(2),
      heapTotalMB: +(mem.heapTotal / 1024 / 1024).toFixed(2)
    },
    gpu,
    nodeProcessCount,
    apiLatencyMs,
    historyGrowth: historyStats,
    bottlenecks
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('monitor.mjs')) {
  const m = await collectPerformanceMetrics({ rootDir: process.argv[2] || process.cwd() });
  console.log(JSON.stringify(m, null, 2));
}
