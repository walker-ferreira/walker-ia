import { useState, FormEvent } from 'react';
import { Shield, X } from 'lucide-react';
import { api } from '../api';

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateProjectForm({ onClose, onCreated }: Props) {
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [fileRead, setFileRead] = useState(true);
  const [fileWrite, setFileWrite] = useState(true);
  const [gitBranch, setGitBranch] = useState(true);
  const [gitCommit, setGitCommit] = useState(true);
  const [gitPush, setGitPush] = useState(false);
  const [gitPr, setGitPr] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!owner.trim() || !repo.trim()) { setError('Owner e repositório são obrigatórios.'); return; }
    if (!/^[A-Za-z0-9_-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) { setError('Owner/repo inválidos. Use apenas letras, números, -, _ ou .'); return; }
    setBusy(true);
    try {
      const projectId = `${owner.trim()}/${repo.trim()}`;
      const permissions = { 'file:read': fileRead, 'file:write': fileWrite, 'git:branch': gitBranch, 'git:commit': gitCommit, 'git:push': gitPush, 'git:pr': gitPr };
      const res = await api<{ ok: boolean; projectId: string }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ owner: owner.trim(), repo: repo.trim(), permissions })
      });
      if (res.ok) { onCreated(); onClose(); }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-text-muted mb-1">Owner</label>
          <input type="text" value={owner} onChange={e => setOwner(e.target.value)} className="input w-full" placeholder="walker-ferreira" disabled={busy} />
        </div>
        <div>
          <label className="block text-xs text-text-muted mb-1">Repositório</label>
          <input type="text" value={repo} onChange={e => setRepo(e.target.value)} className="input w-full" placeholder="SKY-HATCH-LEGENDS" disabled={busy} />
        </div>
      </div>
      <div className="pt-2 border-t border-border-default">
        <div className="text-sm font-medium text-text-secondary mb-2">Permissões</div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={fileRead} onChange={e => setFileRead(e.target.checked)} className="accent-purple-500" disabled={busy} /> Leitura</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={fileWrite} onChange={e => setFileWrite(e.target.checked)} className="accent-purple-500" disabled={busy} /> Escrita local</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitBranch} onChange={e => setGitBranch(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git branch</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitCommit} onChange={e => setGitCommit(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git commit</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitPush} onChange={e => setGitPush(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git push</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitPr} onChange={e => setGitPr(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git PR</label>
        </div>
      </div>
      {error && <div className="p-2 bg-destructive/10 border border-destructive/30 rounded text-error text-sm">{error}</div>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancelar</button>
        <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Criando...' : 'Criar Projeto'}</button>
      </div>
    </form>
  );
}