import { ListChecks } from 'lucide-react';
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

export default function AgentsPanel({ agents, tasks }: Props) {
  return (
    <div className="flex flex-col h-full bg-bg">
      <div className="px-3 h-9 flex items-center border-b border-border bg-bg-elev text-[11px] font-bold text-text-muted shrink-0">
        AGENTES <span className="ml-2 text-text-dim">({agents.length})</span>
      </div>
      <div className="flex-1 overflow-auto p-2 flex flex-col gap-1.5">
        {agents.map(a => {
          const st = a.status || 'idle';
          const prog = a.progress != null ? a.progress : (st === 'done' ? 100 : st === 'working' ? 50 : 0);
          return (
            <div key={a.name} className="bg-panel border border-border rounded-sm p-2">
              <div className="flex justify-between items-center mb-0.5">
                <span className="text-[12px] font-bold">{a.name}</span>
                <span className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-bold ${CLS[st] || CLS.idle}`}>{st}</span>
              </div>
              <div className="text-[10px] text-text-dim truncate">{a.role}</div>
              <div className="h-1 bg-bg-elev rounded mt-1.5 overflow-hidden">
                <div className={`h-full rounded transition-all ${BAR[st] || BAR.idle}`} style={{ width: prog + '%' }} />
              </div>
              <div className="flex justify-between text-[9.5px] text-text-dim mt-1">
                <span className="truncate max-w-[70%]">{a.currentStep || ''}</span><span>{prog}%</span>
              </div>
            </div>
          );
        })}
        {agents.length === 0 && <div className="text-xs text-text-dim px-1">Nenhum agente.</div>}
      </div>
      <div className="border-t border-border shrink-0">
        <div className="px-3 h-9 flex items-center gap-1.5 border-b border-border bg-bg-elev text-[11px] font-bold text-text-muted">
          <ListChecks size={13} /> PLANO
        </div>
        <div className="max-h-40 overflow-auto p-2">
          {tasks.length === 0 ? <div className="text-[11px] text-text-dim">Nenhuma tarefa ativa.</div> :
            tasks.slice(-4).map((t, i) => (
              <div key={i} className="flex items-center gap-2 text-[11px] py-0.5">
                <span className={t.status === 'done' ? 'text-emerald' : t.status === 'failed' ? 'text-rose' : 'text-amber'}>{t.status === 'done' ? '✓' : t.status === 'failed' ? '✗' : '●'}</span>
                <span className="text-text-muted truncate">{t.currentStep || t.label || ''} ({t.progress || 0}%)</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}