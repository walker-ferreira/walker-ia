import { useState } from 'react';
import { ListChecks, Filter, ChevronDown, ChevronUp, Brain, Zap, Terminal, Code, Search, Users, Pause, Play, Square, Settings, MoreVertical } from 'lucide-react';
import type { Agent, Task } from '../types';

interface Props { agents: Agent[]; tasks: Task[]; }

const CLS: Record<string, string> = {
  idle: 'bg-text-dim/15 text-text-muted',
  working: 'bg-amber/15 text-amber',
  done: 'bg-emerald/15 text-emerald',
  error: 'bg-rose/15 text-rose'
};
const BAR: Record<string, string> = {
  idle: 'bg-text-dim', working: 'bg-amber', done: 'bg-emerald', error: 'bg-rose'
};
const STATUS_ORDER = ['working', 'idle', 'done', 'error'];
const AGENT_TYPES = ['all', 'planner', 'executor', 'reviewer', 'researcher', 'coder', 'tester'];

export default function AgentsPanel({ agents, tasks }: Props) {
  const [filter, setFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedAgents, setExpandedAgents] = useState<Set<string>>(new Set());
  const [showDetails, setShowDetails] = useState<string | null>(null);

  const filteredAgents = agents
    .filter(a => filter === 'all' || a.role?.toLowerCase().includes(filter.toLowerCase()) || a.name?.toLowerCase().includes(filter.toLowerCase()))
    .filter(a => statusFilter === 'all' || a.status === statusFilter)
    .sort((a, b) => (STATUS_ORDER.indexOf(a.status || 'idle') - STATUS_ORDER.indexOf(b.status || 'idle')));

  const toggleExpand = (name: string) => {
    setExpandedAgents(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  };

  const isExpanded = (name: string) => expandedAgents.has(name);

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header with filters */}
      <div className="px-3 h-9 flex items-center gap-2 border-b border-border bg-bg-elev text-[11px] font-bold text-text-muted shrink-0">
        <span>AGENTES</span>
        <span className="ml-1 text-text-dim">({filteredAgents.length}/{agents.length})</span>
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="bg-panel border border-border rounded px-2 py-0.5 text-[10px] text-text outline-none focus:border-purple-500/50"
          >
            <option value="all">Todos</option>
            <option value="planner">Planner</option>
            <option value="executor">Executor</option>
            <option value="reviewer">Reviewer</option>
            <option value="researcher">Researcher</option>
            <option value="coder">Coder</option>
            <option value="tester">Tester</option>
          </select>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="bg-panel border border-border rounded px-2 py-0.5 text-[10px] text-text outline-none focus:border-purple-500/50"
          >
            <option value="all">Status</option>
            <option value="working">Executando</option>
            <option value="idle">Ocioso</option>
            <option value="done">Concluído</option>
            <option value="error">Erro</option>
          </select>
          <button onClick={() => { setFilter('all'); setStatusFilter('all'); }} className="p-1 rounded hover:bg-panel text-text-muted hover:text-purple-400" title="Limpar filtros"><Filter size={12} className="opacity-50" /></button>
        </div>
      </div>

      {/* Agents List */}
      <div className="flex-1 overflow-auto p-2 flex flex-col gap-1.5">
        {filteredAgents.length === 0 ? (
          <div className="text-xs text-text-dim px-1 py-4 text-center">Nenhum agente encontrado com os filtros atuais.</div>
        ) : (
          filteredAgents.map(a => {
            const st = a.status || 'idle';
            const prog = a.progress != null ? a.progress : (st === 'done' ? 100 : st === 'working' ? 50 : 0);
            const expanded = isExpanded(a.name);

            return (
              <div key={a.name} className="bg-panel border border-border rounded-sm overflow-hidden">
                <button
                  onClick={() => toggleExpand(a.name)}
                  className="w-full p-2 flex items-center gap-2 text-left"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${st === 'working' ? 'bg-amber/20' : st === 'done' ? 'bg-emerald/20' : st === 'error' ? 'bg-rose/20' : 'bg-purple/20'}`}>
                    {st === 'working' ? <Zap size={14} className="text-amber" /> :
                     st === 'done' ? <CheckCircle size={14} className="text-emerald" /> :
                     st === 'error' ? <AlertTriangle size={14} className="text-rose" /> :
                     <Brain size={14} className="text-purple" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-bold truncate">{a.name}</span>
                      <span className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-bold ${CLS[st] || CLS.idle}`}>{st}</span>
                    </div>
                    <div className="text-[10px] text-text-dim truncate">{a.role}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-24 h-1.5 bg-bg-elev rounded overflow-hidden">
                      <div className={`h-full rounded transition-all ${BAR[st] || BAR.idle}`} style={{ width: prog + '%' }} />
                    </div>
                    <span className="text-[9.5px] text-text-dim font-mono w-8 text-right">{prog}%</span>
                    {expanded ? <ChevronUp size={12} className="text-text-dim" /> : <ChevronDown size={12} className="text-text-dim" />}
                  </div>
                </button>

                {/* Expanded Details */}
                {expanded && (
                  <div className="border-t border-border/50 px-2 py-2 bg-bg-elev/50 animate-slide-down">
                    <div className="grid grid-cols-2 gap-2 text-[10px] mb-2">
                      <div><span className="text-text-dim">Status:</span> <span className="font-mono ml-1">{a.currentStep || '—'}</span></div>
                      <div><span className="text-text-dim">Progresso:</span> <span className="font-mono ml-1">{prog}%</span></div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {st === 'working' && (
                        <button className="btn-ghost btn-xs px-2 py-1" title="Pausar agente"><Pause size={12} /></button>
                      )}
                      {st !== 'working' && st !== 'done' && (
                        <button className="btn-primary btn-xs px-2 py-1" title="Retomar/Executar"><Play size={12} /></button>
                      )}
                      {st !== 'done' && (
                        <button className="btn-danger btn-xs px-2 py-1" title="Cancelar agente"><Square size={12} /></button>
                      )}
                      <button className="btn-ghost btn-xs px-2 py-1 ml-auto" title="Configurações"><Settings size={12} /></button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Tasks Section - Collapsible */}
      <div className="border-t border-border shrink-0">
        <button
          onClick={() => setShowDetails(prev => prev === 'tasks' ? null : 'tasks')}
          className="w-full px-3 h-9 flex items-center justify-between gap-1.5 border-b border-border bg-bg-elev text-[11px] font-bold text-text-muted hover:bg-bg-elev/50"
        >
          <span className="flex items-center gap-1.5">
            <ListChecks size={13} />
            PLANO
            <span className="text-text-dim">({tasks.length})</span>
          </span>
          {showDetails === 'tasks' ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
        {showDetails === 'tasks' && (
          <div className="max-h-48 overflow-auto p-2 animate-slide-down">
            {tasks.length === 0 ? (
              <div className="text-[11px] text-text-dim">Nenhuma tarefa ativa.</div>
            ) : (
              tasks.slice().reverse().map((t, i) => (
                <div key={i} className="flex items-center gap-2 text-[11px] py-1 px-1 rounded hover:bg-panel/50 group">
                  <span className={t.status === 'done' ? 'text-emerald' : t.status === 'failed' ? 'text-rose' : t.status === 'running' ? 'text-amber' : 'text-text-dim'}>
                    {t.status === 'done' ? '✓' : t.status === 'failed' ? '✗' : t.status === 'running' ? '●' : '○'}
                  </span>
                  <span className="text-text-muted truncate flex-1">{t.currentStep || t.label || ''} <span className="text-text-dim font-mono">({t.progress || 0}%)</span></span>
                  <button className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-panel text-text-dim hover:text-purple-400" title="Detalhes da tarefa"><MoreVertical size={10} /></button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import { CheckCircle, AlertTriangle } from 'lucide-react';