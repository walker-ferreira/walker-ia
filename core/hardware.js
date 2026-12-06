/**
 * Hardware Detection (Fase 8.1+)
 *
 * Detecta capacidades do hardware para otimizar uso de modelos locais (Ollama).
 * CPU, RAM, GPU, VRAM, disco.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';

const execFileAsync = promisify(execFile);

export class HardwareDetector {
  constructor() {
    this.cache = null;
    this.cacheTimestamp = 0;
    this.cacheTTL = 60 * 1000; // 1 minute
  }

  /** Detecta hardware completo. */
  async detectHardware(force = false) {
    if (!force && this.cache && Date.now() - this.cacheTimestamp < this.cacheTTL) {
      return this.cache;
    }

    const gpu = await this._detectGPU();
    const hw = {
      cpu: this._detectCPU(),
      ram: this._detectRAM(),
      gpus: gpu.detected ? [gpu] : [],
      disk: this._detectDisk(),
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      detectedAt: new Date().toISOString()
    };

    this.cache = hw;
    this.cacheTimestamp = Date.now();
    return hw;
  }

  _detectCPU() {
    const cpus = os.cpus();
    return {
      model: cpus[0]?.model || 'Unknown',
      cores: cpus.length,
      speedMHz: cpus[0]?.speed || 0,
      loadAvg: os.loadavg()
    };
  }

  _detectRAM() {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    return {
      totalBytes: total,
      freeBytes: free,
      usedBytes: used,
      totalGB: Math.round(total / (1024 ** 3) * 100) / 100,
      freeGB: Math.round(free / (1024 ** 3) * 100) / 100,
      usedPercent: Math.round(used / total * 100)
    };
  }

  async _detectGPU() {
    // Try multiple methods to detect GPU
    const gpu = { detected: false, name: 'Unknown', vramMB: 0, driverVersion: null };
    
    // Method 1: nvidia-smi (Windows/Linux)
    try {
      const { stdout } = await execFileAsync('nvidia-smi', [
        '--query-gpu=name,memory.total,driver_version',
        '--format=csv,noheader,nounits'
      ], { timeout: 5000, windowsHide: true });
      
      const lines = stdout.trim().split('\n');
      if (lines.length > 0) {
        const [name, vram, driver] = lines[0].split(', ').map(s => s.trim());
        gpu.detected = true;
        gpu.name = name;
        gpu.vramMB = parseInt(vram, 10) || 0;
        gpu.driverVersion = driver;
      }
    } catch {}
    
    // Method 2: wmic (Windows fallback)
    if (!gpu.detected && os.platform() === 'win32') {
      try {
        const { stdout } = await execFileAsync('wmic', [
          'path', 'win32_VideoController', 'get', 'name,AdapterRAM', '/format:csv'
        ], { timeout: 5000, windowsHide: true });
        
        const lines = stdout.trim().split('\n').slice(1); // skip header
        for (const line of lines) {
          const parts = line.split(',');
          if (parts.length >= 3) {
            const name = parts[1]?.trim();
            const ram = parseInt(parts[2]?.trim(), 10);
            if (name && ram > 0) {
              gpu.detected = true;
              gpu.name = name;
              gpu.vramMB = Math.round(ram / (1024 ** 2));
              break;
            }
          }
        }
      } catch {}
    }
    
    // Method 3: lspci (Linux fallback)
    if (!gpu.detected && os.platform() === 'linux') {
      try {
        const { stdout } = await execFileAsync('lspci', ['-nn'], { timeout: 5000 });
        const gpuLines = stdout.split('\n').filter(l => /VGA|3D|Display/.test(l));
        if (gpuLines.length > 0) {
          gpu.detected = true;
          gpu.name = gpuLines[0].trim();
          // VRAM not easily available via lspci without root
        }
      } catch {}
    }
    
    return gpu;
  }

  _detectDisk() {
    try {
      const cwd = process.cwd();
      const stats = fs.statSync(cwd);
      // Get disk space for the current drive
      // This is a simplified version - in production you'd want to check the actual drive
      return {
        path: cwd,
        // These would need platform-specific calls for real values
        totalGB: null,
        freeGB: null
      };
    } catch {
      return { path: process.cwd(), totalGB: null, freeGB: null };
    }
  }

  /** Verifica se Ollama pode rodar com o hardware atual. */
  async canRunOllama(minVRAMMB = 2048, minRAMGB = 4) {
    const hw = await this.detectHardware();
    const gpu = hw.gpus[0];
    const checks = {
      vram: (gpu?.vramMB || 0) >= minVRAMMB,
      ram: hw.ram.totalGB >= minRAMGB,
      cpu: hw.cpu.cores >= 4,
      gpuDetected: gpu?.detected === true
    };
    
    return {
      canRun: checks.vram && checks.ram && checks.cpu,
      checks,
      hardware: hw,
      recommendations: this._getOllamaRecommendations(hw, minVRAMMB, minRAMGB)
    };
  }

  _getOllamaRecommendations(hw, minVRAMMB, minRAMGB) {
    const recs = [];
    const gpu = hw.gpus[0];
    if ((gpu?.vramMB || 0) < minVRAMMB) {
      recs.push(`VRAM insuficiente: ${gpu?.vramMB || 0}MB (mínimo ${minVRAMMB}MB). Considere modelos menores (7B quantizado 4-bit precisa ~4GB VRAM).`);
    }
    if (hw.ram.totalGB < minRAMGB) {
      recs.push(`RAM do sistema insuficiente: ${hw.ram.totalGB}GB (mínimo ${minRAMGB}GB).`);
    }
    if (hw.cpu.cores < 4) {
      recs.push(`CPU com poucos cores: ${hw.cpu.cores} (recomendado 4+).`);
    }
    if (!gpu?.detected) {
      recs.push('GPU não detectada - Ollama rodará apenas em CPU (muito lento para modelos >7B).');
    }
    return recs;
  }

  /** Lista modelos Ollama recomendados para o hardware atual. */
  async getRecommendedOllamaModels() {
    const hw = await this.detectHardware();
    const gpu = hw.gpus[0];
    const vramMB = gpu?.vramMB || 0;
    const ramGB = hw.ram.totalGB || 0;
    
    const models = [];
    
    if (vramMB >= 8192 || ramGB >= 16) {
      models.push({ model: 'llama3.1:70b', quantization: 'Q4_K_M', sizeGB: ~40, reason: 'Hardware high-end suporta modelo 70B' });
      models.push({ model: 'llama3.1:8b', quantization: 'Q4_K_M', sizeGB: ~5, reason: 'Modelo balanceado para qualidade/velocidade' });
    } else if (vramMB >= 6144 || ramGB >= 12) {
      models.push({ model: 'llama3.1:8b', quantization: 'Q4_K_M', sizeGB: ~5, reason: 'Ideal para 6-8GB VRAM' });
      models.push({ model: 'qwen2.5-coder:7b', quantization: 'Q4_K_M', sizeGB: ~4.5, reason: 'Especializado em código' });
    } else if (vramMB >= 4096 || ramGB >= 8) {
      models.push({ model: 'llama3.2:3b', quantization: 'Q4_K_M', sizeGB: ~2, reason: 'Leve para 4GB VRAM' });
      models.push({ model: 'phi3:mini', quantization: 'Q4_K_M', sizeGB: ~2.3, reason: 'Microsoft Phi-3 Mini, muito eficiente' });
    } else if (ramGB >= 4) {
      models.push({ model: 'llama3.2:1b', quantization: 'Q4_K_M', sizeGB: ~1.3, reason: 'Ultra-leve para CPU only' });
      models.push({ model: 'tinyllama:1.1b', quantization: 'Q4_K_M', sizeGB: ~0.7, reason: 'Modelo mínimo para testes' });
    } else {
      models.push({ model: 'N/A', reason: 'Hardware insuficiente para Ollama (RAM < 4GB)' });
    }
    
    return { hardware: { vramMB, ramGB }, models };
  }
}

import fs from 'node:fs';

export const hardware = new HardwareDetector();
export default hardware;

/** Named export for detectHardware method. */
export function detectHardware(force = false) {
  return hardware.detectHardware(force);
}

/** Retorna orçamento de VRAM disponível para modelos locais (MB). */
export function vramBudget() {
  return hardware.detectHardware().then(hw => hw.gpus?.[0]?.vramMB || 0);
}

/** Síncrono - usa cache se disponível. */
export function vramBudgetSync() {
  const hw = hardware.cache;
  return hw?.gpus?.[0]?.vramMB || 0;
}

/** Síncrono - retorna CPU/RAM do cache ou detecção básica (sem GPU). */
export function detectHardwareSync() {
  const hw = hardware.cache;
  if (hw) return hw;
  // Fallback básico sem GPU
  return {
    cpu: hardware._detectCPU(),
    ram: hardware._detectRAM(),
    gpus: [],
    disk: hardware._detectDisk(),
    platform: hardware.platform || 'unknown',
    arch: hardware.arch || 'unknown',
    nodeVersion: process.version,
    detectedAt: new Date().toISOString()
  };
}

/** Detecta GPUs disponíveis (retorna array). */
export async function detectGPU() {
  return hardware.detectHardware().then(hw => hw.gpus.filter(g => g.detected));
}