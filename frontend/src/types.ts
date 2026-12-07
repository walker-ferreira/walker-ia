export interface Agent {
  id: string;
  name: string;
  role: string;
  specialty?: string;
  status: string;
  progress?: number;
  currentStep?: string;
  durationMs?: number;
  lastResult?: string;
  lastError?: string;
}

export interface Task {
  id: string;
  agent?: string;
  status: string;
  currentStep?: string;
  label?: string;
  progress?: number;
  dependencies?: string[];
  error?: string;
  result?: string;
}

export interface StatusData {
  version?: string;
  platform?: string;
  project?: string;
  workspace?: string;
  branch?: string;
  running: boolean;
  paused: boolean;
  activeMode: string;
  activeModel: string;
  agents: Agent[];
  tasks: Task[];
  aiUsage?: { totalTokens?: number; total?: number };
  resources?: any;
}

export interface ResourceSnapshot {
  ram?: { totalGB: number; freeGB: number; usedPct: number };
  cpu?: { model: string; cores: number; loadAvg: number; loadPct?: number };
  gpu?: { detected?: boolean; vendor?: string; name: string; vramMB: number; temperature?: number };
  vram?: { vramMB: number; usableMB: number; canRunLocalLLM: boolean };
  pressure?: string;
}

export interface ResourcesData {
  snapshot?: ResourceSnapshot;
  heavy?: any[];
  canStartHeavy?: { ok: boolean; reason?: string };
}

export interface FsEntry {
  name: string;
  dir: boolean;
  path: string;
}

export interface FsData {
  root: string;
  path: string;
  entries: FsEntry[];
}

export interface ConversationMessage {
  role: string;
  text: string;
  model?: string;
  ts?: string;
}

export interface ToolCall {
  name: string;
  args: Record<string, any>;
  result?: any;
  status: 'pending' | 'running' | 'success' | 'error';
  duration?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
  streaming?: boolean;
  tools?: ToolCall[];
}