import { useState, useMemo } from 'react';
import { 
  Brain, Activity, ListChecks, ChevronDown, Search, Filter, 
  Play, Pause, CheckCircle, AlertTriangle, Clock, Zap,
  Settings, Shield, Bug, TestTube, Wrench, Code, Monitor,
  Network, Server, Layers, Sparkles, GitBranch, Users
} from 'lucide-react';
import type { Agent, Task } from '../types';

const AGENT_ICONS: Record<string, React.ReactNode> = {
  master: <Brain size={16} />,
  code: <Code size={16} />,
  roblox: <Monitor size={16} />,
  gamedev: <Monitor size={16} />,
  api: <Network size={16} />,
  review: <Shield size={16} />,
  test: <TestTube size={16} />,
  fix: <Wrench size={16} />,
  github: <GitBranch size={16} />,
  deploy: <Server size={16} />,
  architect: <Layers size={16} />,
  security: <Shield size={16} />,
  qa: <TestTube size={16} />,
};

const AGENT_COLORS: Record<string, string> = {
  master: 'purple',
  code: 'code',
  roblox: 'roblox',
  gamedev: 'gamedev',
  api: 'info',
  review: 'review',
  test: 'test',
  fix: 'fix',
  github: 'github',
  deploy: 'deploy',
  architect: 'architect',
  security: 'security',
  qa: 'qa',
};

const STATUS_LABELS: Record<string, string> = {
  idle: 'Disponível', working: 'Executando', running: 'Executando', busy: 'Executando',
  done: 'Concluído', success: 'Concluído', completed: 'Concluído',
  error: 'Falha', failed: 'Falha', pending: 'Pendente', queued: 'Na fila',
  blocked: 'Bloqueado', paused: 'Pausado', cancelled: 'Cancelado',
};

const isActive = (s: string) => ['working', 'running', 'busy'].includes(s);
const getStatusColor = (s: string) => {
  if (isActive(s)) return 'var(--purple-400)';
  if (['done', 'success', 'completed'].includes(s)) return 'var(--success)';
  if (['error', 'failed', 'blocked'].includes(s)) return 'var(--error)';
  return 'var(--text-dim)';
};

interface Props {
  agents: Agent[];
  tasks: Task[];
  specs?: any[];
}

export default function AgentsPanel({ agents, tasks, specs }: Props) {
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'status' | 'role'>('name');

  const actual = agents.filter(a => a && typeof a.name === 'string');
  const running = actual.filter(a => isActive(a.status)).length;

  const filtered = useMemo(() => {
    let result = actual.filter(a => 
      (!onlyActive || isActive(a.status)) && 
      (a.name + ' ' + a.role + ' ' + (a.id || '')).toLowerCase().includes(search.toLowerCase())
    );
    result.sort((a, b) => {
      if (sortBy === 'status') {
        const sa = isActive(a.status) ? 0 : 1;
        const sb = isActive(b.status) ? 0 : 1;
        if (sa !== sb) return sa - sb;
      }
      return a[sortBy].localeCompare(b[sortBy]);
    });
    return result;
  }, [actual, search, onlyActive, sortBy]);

  const getAgentSpec = (agent: Agent) => {
    if (!specs) return null;
    return specs.find(s => s.name === agent.name || s.id === agent.id);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-bg-surface border-r border-border-default">
      {/* Header */}
      <div className="p-3 border-b border-border-default flex-shrink-0">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-lg flex-center text-purple-400" style={{ background: 'rgba(139, 92, 246, 0.12)' }}>
            <Brain size={18} />
          </div>
          <div>
            <div className="font-semibold text-sm text-text-primary">Central de Agentes</div>
            <div className="text-[10px] text-text-muted">{actual.length} agentes · {running} ativos</div>
          </div>
        </div>

        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-dim" />
            <input 
              className="w-full min-w-0 bg-bg-base border border-border-default rounded-lg px-8 py-1.5 text-sm text-text-primary placeholder:text-text-dim"
              value={search} 
              onChange={e => setSearch(e.target.value)} 
              placeholder="Buscar agente..."
            />
          </div>
          <button 
            onClick={() => setOnlyActive(!onlyActive)}
            className={`btn-ghost btn-sm px-2 ${onlyActive ? 'active text-purple-400' : ''}`}
            title="Somente ativos"
          >
            <Filter size={13} /> Apenas ativos
          </button>
        </div>

        <div className="flex items-center gap-2 mt-2">
          <span className="text-[10px] text-text-muted">Ordenar:</span>
          <select 
            value={sortBy} 
            onChange={e => setSortBy(e.target.value as any)} 
            className="select text-[11px] flex-1 max-w-[120px]"
          >
            <option value="name">Nome</option>
            <option value="status">Status</option>
            <option value="role">Função</option>
          </select>
        </div>
      </div>

      {/* Agents List */}
      <div className="flex-1 overflow-auto p-2 scrollbar-thin">
        {filtered.length === 0 ? (
          <div className="h-full flex-center text-text-dim text-sm px-4">Nenhum agente disponível neste filtro.</div>
        ) : (
          filtered.map((agent, i) => {
            const spec = getAgentSpec(agent);
            const status = agent.status || 'idle';
            const statusColor = getStatusColor(status);
            const agentIcon = spec ? <span className={`agent-icon ${spec.color}`}>{spec.icon}</span> : AGENT_ICONS[agent.id] ? <span className={`agent-icon ${AGENT_COLORS[agent.id] || 'code'}`}>{AGENT_ICONS[agent.id]}</span> : <span className="agent-icon code"><Brain size={16} /></span>;
            const runningTasks = tasks.filter(t => t.agent === agent.id && isActive(t.status)).length;

            return (
              <details key={agent.id || agent.name + i} className="agent-card group" style={{ borderRadius: '10px' }}>
                <summary className="flex items-center gap-3 cursor-pointer list-none p-3">
                  <span style={{ color: statusColor }} className="flex-shrink-0">
                    {isActive(status) ? <Activity size={18} className="animate-pulse" /> : <Brain size={18} />}
                  </span>
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    {agentIcon}
                    <div className="min-w-0">
                      <strong className="block truncate text-sm text-text-primary">{agent.name}</strong>
                      <small className="block truncate text-[10px] text-text-muted">{agent.role || spec?.role || 'Agente'}</small>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[10px] font-medium" style={{ color: statusColor }}>
                      {STATUS_LABELS[status] || status}
                    </span>
                    {runningTasks > 0 && (
                      <span className="badge badge-running text-[9px]">
                        <Zap size={8} /> {runningTasks}
                      </span>
                    )}
                    <ChevronDown size={12} className="text-text-dim transition-transform group-open:rotate-180" />
                  </div>
                </summary>
                <div className="px-3 pb-3 space-y-3 border-t border-border-default/50">
                  <div className="text-[11px] text-text-muted">
                    {agent.currentStep || 'Nenhuma etapa informada.'}
                  </div>
                  {typeof agent.progress === 'number' && Number.isFinite(agent.progress) ? (
                    <div>
                      <div className="flex items-center justify-between mb-1 text-[10px] text-text-dim">
                        <span>Progresso</span>
                        <span className="font-mono">{agent.progress}%</span>
                      </div>
                      <progress max={100} value={Math.max(0, Math.min(100, agent.progress))} className="w-full h-1.5" style={{ accentColor: 'var(--purple-500)' }} />
                    </div>
                  ) : (
                    <div className="text-[10px] text-text-dim">Progresso não informado</div>
                  )}
                  {spec && (
                    <div className="pt-2 border-t border-border-default/50 flex flex-wrap gap-1">
                      {spec.category && <span className="badge badge-neutral text-[9px]">{spec.category}</span>}
                      <span className="badge badge-purple text-[9px]">Especialidade: {spec.id}</span>
                    </div>
                  )}
                </div>
              </details>
            );
          })
        )}
      </div>

      {/* Execution Plan */}
      <details open className="border-t border-border-default shrink-0">
        <summary className="flex items-center gap-2 px-3 py-2 text-xs font-semibold cursor-pointer list-none bg-bg-elevated/50">
          <ListChecks size={14} className="text-text-muted" />
          <span>Plano de Execução</span>
          <span className="ml-auto text-text-muted badge badge-neutral">{tasks.length}</span>
        </summary>
        <div className="max-h-48 overflow-auto p-2 scrollbar-thin">
          {tasks.length === 0 ? (
            <p className="p-2 text-[10px] text-text-muted">Nenhuma tarefa registrada.</p>
          ) : (
            tasks.map((task, i) => (
              <div key={i} className="border-b border-border-default/50 p-2 text-[10px]">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`badge ${isActive(task.status) ? 'badge-running' : task.status === 'completed' || task.status === 'success' || task.status === 'done' ? 'badge-success' : task.status === 'error' || task.status === 'failed' ? 'badge-error' : 'badge-neutral'}`}>
                    {STATUS_LABELS[task.status] || task.status || 'Pendente'}
                  </span>
                  <span className="font-medium text-text-primary truncate flex-1">{task.label || task.currentStep || 'Tarefa'}</span>
                </div>
                <div className="flex items-center gap-2 text-text-dim">
                  {task.agent && <span className="flex-gap-1"><Users size={9} /> {task.agent}</span>}
                  {typeof task.progress === 'number' && (
                    <div className="flex-1 h-1 bg-bg-base rounded-full overflow-hidden">
                      <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, task.progress))}%` }} />
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </details>
    </div>
  );
}