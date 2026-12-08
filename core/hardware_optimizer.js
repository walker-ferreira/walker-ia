/**
 * Hardware Optimization for i5-13420H / RTX 3050 6GB / 8GB RAM / Windows 11
 *
 * Phase 3: Specific optimizations for the target hardware profile
 */

import { hardware } from './hardware.js';
import { resilienceManager } from './resilience.js';
import os from 'node:os';

const TARGET_HARDWARE = {
  cpu: 'Intel Core i5-13420H',
  cpuCores: 8, // 4 performance + 4 efficiency
  cpuThreads: 12,
  gpu: 'NVIDIA RTX 3050 Laptop GPU',
  gpuVRAM: 6144, // 6 GB
  ram: 8192, // 8 GB
  os: 'Windows 11'
};

export class HardwareOptimizer {
  constructor() {
    this.optimizationProfile = null;
    this.performanceMetrics = {
      memoryUsage: [],
      cpuUsage: [],
      taskDurations: [],
      concurrentTasks: []
    };
    this.maxMetricsHistory = 100;
  }

  async detectAndOptimize() {
    const hw = await hardware.detectHardware(true);
    this.optimizationProfile = this._createOptimizationProfile(hw);
    this._applyOptimizations(this.optimizationProfile);
    return this.optimizationProfile;
  }

  _createOptimizationProfile(hw) {
    const cpu = hw.cpu;
    const ram = hw.ram;
    const gpu = hw.gpus[0];

    const profile = {
      hardware: {
        cpu: { model: cpu.model, cores: cpu.cores, threads: cpu.cores * 1.5 }, // Approximate for hybrid
        ram: { totalGB: ram.totalGB, freeGB: ram.freeGB },
        gpu: { name: gpu?.name, vramMB: gpu?.vramMB || 0 },
        matchesTarget: this._matchesTargetHardware(hw)
      },
      concurrency: {
        maxConcurrentTasks: this._calculateMaxConcurrency(cpu, ram),
        ollamaConcurrency: this._calculateOllamaConcurrency(gpu, ram),
        agentPoolCapacity: this._calculateAgentPoolCapacity(cpu, ram),
        heavyTaskLimit: this._calculateHeavyTaskLimit(ram)
      },
      memory: {
        maxHeapMB: this._calculateMaxHeap(ram),
        gcInterval: this._calculateGCInterval(ram),
        cacheSizeLimit: this._calculateCacheLimit(ram),
        checkpointCompression: ram.totalGB <= 8
      },
      modelSelection: {
        preferLocal: true,
        maxLocalModelSize: this._getMaxLocalModelSize(gpu, ram),
        quantizationPreference: this._getQuantizationPreference(gpu, ram),
        fallbackToCloud: true,
        cloudBudgetPriority: 'free_only'
      },
      monitoring: {
        enableMetrics: true,
        sampleIntervalMs: 5000,
        alertCooldownMs: 30000, // 30 second cooldown between alerts
        alertThresholds: {
          memoryPercent: 95, // Higher threshold for 8GB systems
          cpuPercent: 90,
          vramPercent: 90
        }
      }
    };

    return profile;
  }

  _matchesTargetHardware(hw) {
    const cpu = hw.cpu;
    const ram = hw.ram;
    const gpu = hw.gpus[0];

    return (
      cpu.model.includes('i5-13420H') ||
      cpu.model.includes('13th Gen') ||
      (ram.totalGB >= 7.5 && ram.totalGB <= 8.5) ||
      (gpu?.name?.includes('RTX 3050') && gpu?.vramMB >= 5500 && gpu?.vramMB <= 6500)
    );
  }

  _calculateMaxConcurrency(cpu, ram) {
    // i5-13420H: 8 cores, 12 threads
    // With 8GB RAM, limit concurrent heavy tasks
    const baseConcurrency = Math.max(2, Math.floor(cpu.cores / 2));
    const ramConstraint = ram.totalGB >= 16 ? 6 : ram.totalGB >= 12 ? 4 : 3;
    return Math.min(baseConcurrency, ramConstraint);
  }

  _calculateOllamaConcurrency(gpu, ram) {
    // RTX 3050 6GB can run one 7B model or two 3B models
    const vram = gpu?.vramMB || 0;
    if (vram >= 8192) return 2;
    if (vram >= 6144) return 1; // One 7B Q4_K_M or two 3B
    if (vram >= 4096) return 1;
    return 0; // CPU only
  }

  _calculateAgentPoolCapacity(cpu, ram) {
    // Base capacity per agent type
    const base = {
      code: 2,
      gamedev: 2,
      roblox: 2,
      security: 1,
      architect: 1,
      fix: 1,
      qa: 1,
      github: 1,
      deploy: 1
    };

    // Scale down for 8GB RAM
    const ramFactor = ram.totalGB >= 16 ? 1.5 : ram.totalGB >= 12 ? 1.2 : 0.8;
    const cpuFactor = cpu.cores >= 12 ? 1.3 : cpu.cores >= 8 ? 1.0 : 0.8;

    const scaled = {};
    for (const [agent, cap] of Object.entries(base)) {
      scaled[agent] = Math.max(1, Math.round(cap * ramFactor * cpuFactor));
    }

    return scaled;
  }

  _calculateHeavyTaskLimit(ram) {
    // Heavy tasks: large model inference, compilation, bundling
    if (ram.totalGB >= 16) return 3;
    if (ram.totalGB >= 12) return 2;
    return 1; // 8GB RAM
  }

  _calculateMaxHeap(ram) {
    // Leave 2-3GB for OS and other processes
    const reservedGB = ram.totalGB >= 16 ? 3 : ram.totalGB >= 12 ? 2.5 : 2;
    const availableGB = ram.totalGB - reservedGB;
    return Math.max(512, Math.floor(availableGB * 1024 * 0.7)); // 70% of available
  }

  _calculateGCInterval(ram) {
    // More frequent GC with less RAM
    if (ram.totalGB >= 16) return 60000; // 1 minute
    if (ram.totalGB >= 12) return 45000;
    if (ram.totalGB >= 8) return 30000;
    return 15000;
  }

  _calculateCacheLimit(ram) {
    // Cache size in MB
    if (ram.totalGB >= 16) return 512;
    if (ram.totalGB >= 12) return 256;
    if (ram.totalGB >= 8) return 128;
    return 64;
  }

  _getMaxLocalModelSize(gpu, ram) {
    const vram = gpu?.vramMB || 0;
    const sysRAM = ram.totalGB || 0;

    // VRAM-based limits (with 20% overhead)
    if (vram >= 10240) return '70B'; // 10GB+
    if (vram >= 8192) return '13B-34B'; // 8GB
    if (vram >= 6144) return '7B-8B'; // 6GB (RTX 3050)
    if (vram >= 4096) return '3B-7B'; // 4GB
    if (sysRAM >= 16) return '7B'; // System RAM fallback
    if (sysRAM >= 8) return '3B'; // 8GB system
    return '1B'; // Minimal
  }

  _getQuantizationPreference(gpu, ram) {
    const vram = gpu?.vramMB || 0;
    // Prefer Q4_K_M for best quality/size balance on consumer hardware
    if (vram >= 6144) return ['Q4_K_M', 'Q5_K_M', 'Q8_0'];
    if (vram >= 4096) return ['Q4_K_M', 'Q3_K_M'];
    return ['Q4_K_M', 'Q2_K']; // CPU/low VRAM
  }

  _applyOptimizations(profile) {
    // Apply concurrency limits to resilience manager
    resilienceManager.maxConcurrent = profile.concurrency.maxConcurrentTasks;

    // Configure Node.js memory limits
    const maxHeapMB = profile.memory.maxHeapMB;
    if (maxHeapMB && !process.env.NODE_OPTIONS?.includes('max-old-space-size')) {
      // This would need to be set at process startup
      // We can't change it at runtime, but we log the recommendation
      console.log(`[HardwareOptimizer] Recommended NODE_OPTIONS: --max-old-space-size=${maxHeapMB}`);
    }

    // Start monitoring if enabled
    if (profile.monitoring.enableMetrics) {
      this._startMonitoring(profile.monitoring);
    }
  }

  _startMonitoring(config) {
    if (this.monitoringInterval) return;

    this.lastAlertTime = 0;
    this.alertCooldownMs = config.alertCooldownMs || 30000;

    this.monitoringInterval = setInterval(() => {
      this._collectMetrics(config.alertThresholds);
    }, config.sampleIntervalMs);
  }

  _collectMetrics(thresholds) {
    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedPercent = ((totalMem - freeMem) / totalMem) * 100;

    this.performanceMetrics.memoryUsage.push({ heapUsed: mem.heapUsed, heapTotal: mem.heapTotal, rss: mem.rss, systemUsedPercent: usedPercent, timestamp: Date.now() });
    this.performanceMetrics.cpuUsage.push({ user: cpu.user, system: cpu.system, timestamp: Date.now() });

    // Trim history
    for (const key of Object.keys(this.performanceMetrics)) {
      if (this.performanceMetrics[key].length > this.maxMetricsHistory) {
        this.performanceMetrics[key].shift();
      }
    }

    // Check alerts with cooldown
    const now = Date.now();
    if (usedPercent > thresholds.memoryPercent && (now - this.lastAlertTime) > this.alertCooldownMs) {
      console.warn(`[HardwareOptimizer] ALERT: System memory usage at ${usedPercent.toFixed(1)}% (threshold: ${thresholds.memoryPercent}%)`);
      this.lastAlertTime = now;
    }
  }

  getOptimizationProfile() {
    return this.optimizationProfile;
  }

  getPerformanceMetrics() {
    return { ...this.performanceMetrics };
  }

  getCurrentResourceUsage() {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    return {
      process: {
        heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
        rssMB: Math.round(mem.rss / 1024 / 1024),
        externalMB: Math.round(mem.external / 1024 / 1024)
      },
      system: {
        totalGB: Math.round(totalMem / 1024 / 1024 / 1024 * 100) / 100,
        freeGB: Math.round(freeMem / 1024 / 1024 / 1024 * 100) / 100,
        usedPercent: Math.round(((totalMem - freeMem) / totalMem) * 100)
      },
      timestamp: Date.now()
    };
  }

  async benchmarkModelLoading(modelName, provider = 'ollama') {
    const start = Date.now();
    try {
      const { aiConnector } = await import('../connectors/ai_connector.js');
      const res = await aiConnector.generateText({
        prompt: 'Test',
        model: modelName,
        mode: 'FAST',
        maxTokens: 10
      });
      return {
        model: modelName,
        provider,
        loadTimeMs: Date.now() - start,
        success: true,
        responseLength: res.length
      };
    } catch (err) {
      return {
        model: modelName,
        provider,
        loadTimeMs: Date.now() - start,
        success: false,
        error: err.message
      };
    }
  }

  async runOptimizationBenchmark() {
    console.log('[HardwareOptimizer] Iniciando benchmark de otimização...');

    const results = {
      hardware: this.optimizationProfile?.hardware,
      concurrency: this.optimizationProfile?.concurrency,
      memory: this.optimizationProfile?.memory,
      modelTests: [],
      recommendations: []
    };

    // Test recommended models
    const { getRecommendedOllamaModels } = await import('./hardware.js');
    const recommended = await getRecommendedOllamaModels();

    for (const model of recommended.models.slice(0, 3)) {
      if (model.model !== 'N/A') {
        const test = await this.benchmarkModelLoading(model.model, 'ollama');
        results.modelTests.push({ ...model, ...test });
      }
    }

    // Generate recommendations
    const usage = this.getCurrentResourceUsage();
    if (usage.system.usedPercent > 70) {
      results.recommendations.push('Uso de memória do sistema alto. Considere fechar aplicações desnecessárias.');
    }
    if (usage.process.heapUsedMB > this.optimizationProfile?.memory?.maxHeapMB * 0.8) {
      results.recommendations.push('Heap do processo próximo do limite. Reduza cache ou concorrência.');
    }

    return results;
  }

  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }
}

export const hardwareOptimizer = new HardwareOptimizer();
export default HardwareOptimizer;