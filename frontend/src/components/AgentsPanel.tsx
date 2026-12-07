import { useState, useMemo } from 'react';
import { 
  Brain, Activity, ListChecks, ChevronDown, Search, Filter, 
  Play, Pause, CheckCircle, AlertTriangle, Clock, Zap,
  Settings, Shield, Bug, TestTube, Wrench, Code, Monitor,
  Network, Server, Layers, Sparkles, GitBranch, Users,
  Palette, Joystick, Globe, Cpu, Database, Terminal, 
  FileCode, BarChart3, MessageSquare, FolderTree,
  MoreHorizontal, Eye, EyeOff
} from 'lucide-react';
import type { Agent, Task } from '../types';

const AGENT_SPECS = {
  master: { 
    name: 'Orquestrador', 
    role: 'Coordenação geral e delegação de tarefas',
    icon: <Brain size={16} />,
    color: 'master',
    category: 'Core'
  },
  code: { 
    name: 'Desenvolvedor', 
    role: 'Escrita, refatoração e análise de código',
    icon: <Code size={16} />,
    color: 'code',
    category: 'Desenvolvimento'
  },
  roblox: { 
    name: 'Roblox Dev', 
    role: 'Scripts Luau, sistemas de jogo, Roblox Studio',
    icon: <Monitor size={16} />,
    color: 'roblox',
    category: 'Game Dev'
  },
  gamedev: { 
    name: 'Game Developer', 
    role: 'Unity, Godot, motores de jogo, assets 3D',
    icon: <Joystick size={16} />,
    color: 'gamedev',
    category: 'Game Dev'
  },
  api: { 
    name: 'API Engineer', 
    role: 'REST, GraphQL, WebSockets, microserviços',
    icon: <Network size={16} />,
    color: 'api',
    category: 'Backend'
  },
  review: { 
    name: 'Code Reviewer', 
    role: 'Análise de qualidade, security, best practices',
    icon: <Shield size={16} />,
    color: 'review',
    category: 'Qualidade'
  },
  test: { 
    name: 'QA Engineer', 
    role: 'Testes unitários, integração, E2E, automação',
    icon: <TestTube size={16} />,
    color: 'test',
    category: 'Qualidade'
  },
  fix: { 
    name: 'Bug Fixer', 
    role: 'Diagnóstico e correção de erros runtime',
    icon: <Wrench size={16} />,
    color: 'fix',
    category: 'Manutenção'
  },
  github: { 
    name: 'GitHub Manager', 
    role: 'PRs, issues, CI/CD, git workflows',
    icon: <GitBranch size={16} />,
    color: 'github',
    category: 'DevOps'
  },
  deploy: { 
    name: 'Deploy Engineer', 
    role: 'Deploy, infraestrutura, containers, cloud',
    icon: <Server size={16} />,
    color: 'deploy',
    category: 'DevOps'
  },
  architect: { 
    name: 'Arquiteto', 
    role: 'Design de sistemas, padrões, decisões técnicas',
    icon: <Layers size={16} />,
    color: 'architect',
    category: 'Arquitetura'
  },
  security: { 
    name: 'Security Auditor', 
    role: 'Análise de vulnerabilidades, hardening',
    icon: <Shield size={16} />,
    color: 'security',
    category: 'Segurança'
  },
  qa: { 
    name: 'Quality Assurance', 
    role: 'Validação funcional, performance, acessibilidade',
    icon: <TestTube size={16} />,
    color: 'qa',
    category: 'Qualidade'
  },
  creative: { 
    name: 'Creative Designer', 
    role: 'UI/UX, 3D, materiais, assets visuais',
    icon: <Palette size={16} />,
    color: 'creative',
    category: 'Criativo'
  },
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
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);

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
      return String(a[sortBy] || '').localeCompare(String(b[sortBy] || ''));
    });
    return result;
  }, [actual, search, onlyActive, sortBy]);

  const agentKind = (agent: Agent) => String(agent.id || agent.name || '').toLowerCase().replace(/_agent$/, '');
  const getAgentSpec = (agent: Agent) => {
    if (!specs) return null;
    return specs.find(s => s.name === agent.name || s.id === agentKind(agent));
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-bg-surface border-l border-border-default">
      {/* Header */}
      <div className="p-3 border-b border-border-default flex-shrink-0">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(139, 92, 246, 0.12)' }}>
            <Users size={18} className="text-purple-400" />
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
              className="input input-sm w-full min-w-0"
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
          <div className="h-full flex items-center justify-center text-text-dim text-sm px-4">Nenhum agente disponível neste filtro.</div>
        ) : (
          filtered.map((agent, i) => {
            const spec = getAgentSpec(agent);
            const status = agent.status || 'idle';
            const statusColor = getStatusColor(status);
            const kind = agentKind(agent);
            const specData = AGENT_SPECS[kind as keyof typeof AGENT_SPECS] || AGENT_SPECS.master;
            const runningTasks = tasks.filter(t => t.agent === agent.id && isActive(t.status)).length;

            return (
              <div key={agent.id || agent.name + i} className="agent-card mb-2" style={{ borderRadius: 'var(--radius-md)' }}>
                <button
                  className="agent-card-header w-full"
                  onClick={() => setExpandedAgent(expandedAgent === agent.id ? null : agent.id)}
                  style={{ borderRadius: 'var(--radius-md)' }}
                >
                  <div className="agent-icon-wrapper flex-shrink-0">
                    <span className={`agent-icon ${specData.color}`}>
                      {specData.icon}
                    </span>
                  </div>
                  <div className="agent-info min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <strong className="name truncate text-sm text-text-primary">{agent.name}</strong>
                      <span className="text-[10px] text-text-dim font-mono capitalize">{specData.role}</span>
                    </div>
                    <small className="role truncate block text-[10px] text-text-muted">{specData.category}</small>
                  </div>
                  <div className="agent-meta flex items-center gap-2 flex-shrink-0">
                    {runningTasks > 0 && (
                      <span className="badge badge-running text-[9px]">
                        <Zap size={8} /> {runningTasks}
                      </span>
                    )}
                    <span 
                      className="status-dot flex-shrink-0" 
                      style={{ 
                        width: '8px', 
                        height: '8px',
                        backgroundColor: statusColor, 
                        opacity: isActive(status) ? 1 : 0.6,
                        boxShadow: isActive(status) ? `0 0 8px ${statusColor}` : 'none'
                      }} 
                    />
                    <ChevronDown size={12} className="text-text-dim transition-transform" style={{ transform: expandedAgent === agent.id ? 'rotate(180deg)' : 'rotate(0deg)' }} />
                  </div>
                </button>
                
                {expandedAgent === agent.id && (
                  <div className="agent-card-details px-3 pb-3 pt-2 border-t border-border-subtle animate-slide-down">
                    <div className="text-[11px] text-text-muted mb-3">
                      {agent.currentStep || 'Nenhuma etapa informada.'}
                    </div>
                    {typeof agent.progress === 'number' && Number.isFinite(agent.progress) ? (
                      <div>
                        <div className="flex items-center justify-between mb-1 text-[10px] text-text-dim">
                          <span>Progresso</span>
                          <span className="font-mono">{agent.progress}%</span>
                        </div>
                        <div className="progress-bar" style={{ height: '4px', borderRadius: '2px', background: 'var(--bg-input)', overflow: 'hidden' }}>
                          <div className="progress-fill" style={{ 
                            height: '100%', 
                            borderRadius: '2px', 
                            background: 'linear-gradient(90deg, var(--purple-500), var(--purple-400))',
                            width: `${Math.max(0, Math.min(100, agent.progress))}%` 
                          }} />
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-text-dim">Progresso não informado</div>
                    )}
                    {spec && (
                      <div className="pt-2 mt-2 border-t border-border-subtle flex flex-wrap gap-1">
                        {spec.category && <span className="badge badge-neutral text-[9px]">{spec.category}</span>}
                        <span className="badge badge-purple text-[9px]">Especialidade: {spec.id}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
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
              <div key={i} className="border-b border-border-subtle p-2 text-[10px]">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`badge ${isActive(task.status) ? 'badge-running' : task.status === 'completed' || task.status === 'success' || task.status === 'done' ? 'badge-success' : task.status === 'error' || task.status === 'failed' ? 'badge-error' : 'badge-neutral'}`}>
                    {STATUS_LABELS[task.status] || task.status || 'Pendente'}
                  </span>
                  <span className="font-medium text-text-primary truncate flex-1">{task.label || task.currentStep || 'Tarefa'}</span>
                </div>
                <div className="flex items-center gap-2 text-text-dim">
                  {task.agent && <span className="flex items-center gap-1"><Users size={9} /> {task.agent}</span>}
                  {typeof task.progress === 'number' && (
                    <div className="flex-1 h-1 bg-bg-input rounded-full overflow-hidden">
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