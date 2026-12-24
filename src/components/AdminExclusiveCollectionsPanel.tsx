import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  History,
  Lock,
  Plus,
  RefreshCw,
  ScrollText,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  AdminAuditLog,
  AdminIncident,
  AdminIncidentEvidence,
  AdminIncidentSeverity,
  AdminIncidentStatus,
  AdminIncidentTimelineEntry,
  AdminInternalTask,
  AdminPolicy,
  AdminPolicyRevision,
  AdminSystemSnapshot,
  AdminWatchlistItem,
  AdminWatchlistNote,
  GovernanceRole,
} from '../types/wiki';
import {
  addIncidentEvidence,
  addIncidentTimelineEntry,
  addWatchlistNote,
  appendAdminAuditLog,
  createAdminIncident,
  createAdminInternalTask,
  createAdminSystemSnapshot,
  createAdminWatchlistItem,
  deleteAdminIncident,
  deleteAdminInternalTask,
  deleteAdminPolicy,
  deleteAdminSystemSnapshot,
  deleteAdminWatchlistItem,
  deleteIncidentEvidence,
  deleteWatchlistNote,
  fetchAdminAuditLogs,
  fetchAdminIncidents,
  fetchAdminInternalTasks,
  fetchAdminPolicies,
  fetchAdminSystemSnapshots,
  fetchAdminWatchlists,
  fetchIncidentEvidence,
  fetchIncidentTimeline,
  fetchPolicyRevisions,
  fetchWatchlistNotes,
  saveAdminPolicy,
  toggleAdminWatchlistItem,
  updateAdminIncidentStatus,
  updateAdminInternalTaskStatus,
} from '../lib/adminVaultService';
import { formatRelativeTime } from '../lib/markdownUtils';

type VaultTab = 'incidents' | 'policies' | 'watchlists' | 'tasks' | 'audit' | 'snapshots';

interface AdminExclusiveCollectionsPanelProps {
  currentUser: User;
  currentUserRole: GovernanceRole;
  pageCount: number;
  userCount: number;
  onFeedback?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const SEVERITY_BADGE: Record<AdminIncidentSeverity, string> = {
  low: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  medium: 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300',
  high: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  critical: 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300',
};

const RISK_BADGE: Record<AdminWatchlistItem['riskLevel'], string> = {
  low: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  medium: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  high: 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300',
};

const PRIORITY_BADGE: Record<AdminInternalTask['priority'], string> = {
  low: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  medium: 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300',
  high: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  urgent: 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300',
};

export const AdminExclusiveCollectionsPanel: React.FC<AdminExclusiveCollectionsPanelProps> = ({
  currentUser,
  currentUserRole,
  pageCount,
  userCount,
  onFeedback,
  onError,
}) => {
  const isBureaucrat = currentUserRole === 'bureaucrat';
  const [vaultTab, setVaultTab] = React.useState<VaultTab>('incidents');
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  const [incidents, setIncidents] = React.useState<AdminIncident[]>([]);
  const [policies, setPolicies] = React.useState<AdminPolicy[]>([]);
  const [watchlists, setWatchlists] = React.useState<AdminWatchlistItem[]>([]);
  const [tasks, setTasks] = React.useState<AdminInternalTask[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<AdminAuditLog[]>([]);
  const [snapshots, setSnapshots] = React.useState<AdminSystemSnapshot[]>([]);

  // Expanded subcollections
  const [selectedIncidentId, setSelectedIncidentId] = React.useState<string | null>(null);
  const [timeline, setTimeline] = React.useState<AdminIncidentTimelineEntry[]>([]);
  const [evidence, setEvidence] = React.useState<AdminIncidentEvidence[]>([]);
  const [timelineNote, setTimelineNote] = React.useState('');
  const [evLabel, setEvLabel] = React.useState('');
  const [evKind, setEvKind] = React.useState<AdminIncidentEvidence['kind']>('url');
  const [evRef, setEvRef] = React.useState('');

  const [selectedPolicyId, setSelectedPolicyId] = React.useState<string | null>(null);
  const [policyRevisions, setPolicyRevisions] = React.useState<AdminPolicyRevision[]>([]);

  const [selectedWatchId, setSelectedWatchId] = React.useState<string | null>(null);
  const [watchNotes, setWatchNotes] = React.useState<AdminWatchlistNote[]>([]);
  const [watchNoteInput, setWatchNoteInput] = React.useState('');

  // Form states
  const [incTitle, setIncTitle] = React.useState('');
  const [incCategory, setIncCategory] = React.useState<AdminIncident['category']>('security');
  const [incSeverity, setIncSeverity] = React.useState<AdminIncidentSeverity>('medium');
  const [incSummary, setIncSummary] = React.useState('');
  const [incSlug, setIncSlug] = React.useState('');

  const [polEditing, setPolEditing] = React.useState<AdminPolicy | null>(null);
  const [polTitle, setPolTitle] = React.useState('');
  const [polScope, setPolScope] = React.useState<AdminPolicy['scope']>('governance');
  const [polStatus, setPolStatus] = React.useState<AdminPolicy['status']>('active');
  const [polBody, setPolBody] = React.useState('');
  const [polChangeNote, setPolChangeNote] = React.useState('');

  const [wlKind, setWlKind] = React.useState<AdminWatchlistItem['targetKind']>('page');
  const [wlValue, setWlValue] = React.useState('');
  const [wlReason, setWlReason] = React.useState('');
  const [wlRisk, setWlRisk] = React.useState<AdminWatchlistItem['riskLevel']>('medium');

  const [taskTitle, setTaskTitle] = React.useState('');
  const [taskDesc, setTaskDesc] = React.useState('');
  const [taskPriority, setTaskPriority] = React.useState<AdminInternalTask['priority']>('medium');
  const [taskDue, setTaskDue] = React.useState('');

  const [auditAction, setAuditAction] = React.useState('');
  const [auditSummary, setAuditSummary] = React.useState('');
  const [auditSeverity, setAuditSeverity] = React.useState<AdminAuditLog['severity']>('info');

  const [snapLabel, setSnapLabel] = React.useState('');
  const [snapSummary, setSnapSummary] = React.useState('');

  const reportError = React.useCallback(
    (err: unknown, fallback: string) => {
      const msg = err instanceof Error ? err.message : fallback;
      onError?.(msg);
    },
    [onError]
  );

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [inc, pol, wl, tsk, aud, snp] = await Promise.all([
        fetchAdminIncidents().catch(() => [] as AdminIncident[]),
        fetchAdminPolicies().catch(() => [] as AdminPolicy[]),
        fetchAdminWatchlists().catch(() => [] as AdminWatchlistItem[]),
        fetchAdminInternalTasks().catch(() => [] as AdminInternalTask[]),
        fetchAdminAuditLogs().catch(() => [] as AdminAuditLog[]),
        isBureaucrat
          ? fetchAdminSystemSnapshots().catch(() => [] as AdminSystemSnapshot[])
          : Promise.resolve([] as AdminSystemSnapshot[]),
      ]);
      setIncidents(inc);
      setPolicies(pol);
      setWatchlists(wl);
      setTasks(tsk);
      setAuditLogs(aud);
      setSnapshots(snp);
    } catch (err) {
      reportError(err, 'Falha ao carregar coleções administrativas.');
    } finally {
      setLoading(false);
    }
  }, [isBureaucrat, reportError]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openIncidentDetails = async (incidentId: string) => {
    if (selectedIncidentId === incidentId) {
      setSelectedIncidentId(null);
      return;
    }
    setSelectedIncidentId(incidentId);
    try {
      const [tl, ev] = await Promise.all([
        fetchIncidentTimeline(incidentId),
        fetchIncidentEvidence(incidentId),
      ]);
      setTimeline(tl);
      setEvidence(ev);
    } catch (err) {
      reportError(err, 'Não foi possível carregar subcoleções do incidente.');
    }
  };

  const openPolicyRevisions = async (policyId: string) => {
    if (selectedPolicyId === policyId) {
      setSelectedPolicyId(null);
      return;
    }
    setSelectedPolicyId(policyId);
    try {
      setPolicyRevisions(await fetchPolicyRevisions(policyId));
    } catch (err) {
      reportError(err, 'Não foi possível carregar histórico de revisões.');
    }
  };

  const openWatchlistNotes = async (watchId: string) => {
    if (selectedWatchId === watchId) {
      setSelectedWatchId(null);
      return;
    }
    setSelectedWatchId(watchId);
    try {
      setWatchNotes(await fetchWatchlistNotes(watchId));
    } catch (err) {
      reportError(err, 'Não foi possível carregar notas do monitoramento.');
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createAdminIncident({
        actor: currentUser,
        actorRole: currentUserRole,
        title: incTitle,
        category: incCategory,
        severity: incSeverity,
        summary: incSummary,
        affectedSlug: incSlug,
      });
      setIncTitle('');
      setIncSummary('');
      setIncSlug('');
      onFeedback?.('Incidente registrado em admin_incidents com timeline inicial.');
      await loadAll();
    } catch (err) {
      reportError(err, 'Erro ao criar incidente.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTimeline = async (incidentId: string) => {
    setBusy(true);
    try {
      await addIncidentTimelineEntry({
        actor: currentUser,
        incidentId,
        action: 'note',
        note: timelineNote,
      });
      setTimelineNote('');
      setTimeline(await fetchIncidentTimeline(incidentId));
      onFeedback?.('Entrada adicionada à subcoleção timeline.');
    } catch (err) {
      reportError(err, 'Erro ao adicionar anotação.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddEvidence = async (incidentId: string) => {
    setBusy(true);
    try {
      await addIncidentEvidence({
        actor: currentUser,
        incidentId,
        label: evLabel,
        kind: evKind,
        reference: evRef,
      });
      setEvLabel('');
      setEvRef('');
      setEvidence(await fetchIncidentEvidence(incidentId));
      onFeedback?.('Evidência anexada à subcoleção evidence.');
    } catch (err) {
      reportError(err, 'Erro ao anexar evidência.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const savedId = await saveAdminPolicy({
        actor: currentUser,
        actorRole: currentUserRole,
        existing: polEditing,
        title: polTitle,
        scope: polScope,
        status: polStatus,
        body: polBody,
        changeNote: polChangeNote,
      });
      setPolEditing(null);
      setPolTitle('');
      setPolBody('');
      setPolChangeNote('');
      onFeedback?.('Política interna salva com revisão imutável.');
      await loadAll();
      if (selectedPolicyId === savedId) {
        setPolicyRevisions(await fetchPolicyRevisions(savedId));
      }
    } catch (err) {
      reportError(err, 'Erro ao salvar política interna.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createAdminWatchlistItem({
        actor: currentUser,
        actorRole: currentUserRole,
        targetKind: wlKind,
        targetValue: wlValue,
        reason: wlReason,
        riskLevel: wlRisk,
      });
      setWlValue('');
      setWlReason('');
      onFeedback?.('Alvo adicionado em admin_watchlists.');
      await loadAll();
    } catch (err) {
      reportError(err, 'Erro ao adicionar alvo monitorado.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createAdminInternalTask({
        actor: currentUser,
        actorRole: currentUserRole,
        title: taskTitle,
        description: taskDesc,
        priority: taskPriority,
        dueDateIso: taskDue,
      });
      setTaskTitle('');
      setTaskDesc('');
      setTaskDue('');
      onFeedback?.('Tarefa criada em admin_internal_tasks.');
      await loadAll();
    } catch (err) {
      reportError(err, 'Erro ao criar tarefa interna.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAuditEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await appendAdminAuditLog({
        actor: currentUser,
        actorRole: currentUserRole,
        action: auditAction || 'manual.note',
        targetType: 'system',
        targetId: 'staff-vault',
        summary: auditSummary,
        severity: auditSeverity,
      });
      setAuditAction('');
      setAuditSummary('');
      onFeedback?.('Registro imutável adicionado a admin_audit_logs.');
      await loadAll();
    } catch (err) {
      reportError(err, 'Erro ao registrar auditoria.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createAdminSystemSnapshot({
        actor: currentUser,
        actorRole: currentUserRole,
        label: snapLabel,
        summary: snapSummary,
        pageCount,
        userCount,
        incidentCount: incidents.filter((i) => i.status !== 'closed').length,
      });
      setSnapLabel('');
      setSnapSummary('');
      onFeedback?.('Snapshot administrativo salvo.');
      await loadAll();
    } catch (err) {
      reportError(err, 'Erro ao criar snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: VaultTab; label: string; count: number; icon: React.ReactNode; locked?: boolean }> = [
    { id: 'incidents', label: 'Incidentes', count: incidents.length, icon: <AlertTriangle className="w-3.5 h-3.5" /> },
    { id: 'policies', label: 'Políticas', count: policies.length, icon: <ScrollText className="w-3.5 h-3.5" /> },
    { id: 'watchlists', label: 'Monitoramento', count: watchlists.length, icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'tasks', label: 'Tarefas Staff', count: tasks.length, icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'audit', label: 'Auditoria Geral', count: auditLogs.length, icon: <History className="w-3.5 h-3.5" /> },
    {
      id: 'snapshots',
      label: 'Snapshots',
      count: snapshots.length,
      icon: <Archive className="w-3.5 h-3.5" />,
      locked: !isBureaucrat,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0b0f17] p-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Cofre Administrativo — Coleções & Subcoleções Exclusivas</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            6 coleções e 4 subcoleções protegidas exclusivamente para administradores e burocratas no Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 overflow-x-auto max-w-full">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setVaultTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              vaultTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            <span className="font-mono text-[10px] opacity-70">({t.count})</span>
            {t.locked && <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">Carregando coleções exclusivas…</div>
      ) : vaultTab === 'incidents' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateIncident}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>Abrir incidente em <code className="font-mono">admin_incidents</code></span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <input
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="Título do incidente"
                required
                className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100"
              />
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value as AdminIncident['category'])}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100"
              >
                <option value="security">Segurança</option>
                <option value="vandalism">Vandalismo</option>
                <option value="privacy">Privacidade / LGPD</option>
                <option value="abuse">Abuso / Spam</option>
                <option value="infrastructure">Infraestrutura</option>
                <option value="other">Outro</option>
              </select>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as AdminIncidentSeverity)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100"
              >
                <option value="low">Severidade: Baixa</option>
                <option value="medium">Severidade: Média</option>
                <option value="high">Severidade: Alta</option>
                <option value="critical">Severidade: Crítica</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <textarea
                value={incSummary}
                onChange={(e) => setIncSummary(e.target.value)}
                rows={2}
                required
                placeholder="Descrição objetiva do incidente e ações iniciais…"
                className="md:col-span-3 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100"
              />
              <div className="flex flex-col gap-2">
                <input
                  value={incSlug}
                  onChange={(e) => setIncSlug(e.target.value)}
                  placeholder="Slug afetado (opcional)"
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                >
                  Registrar incidente
                </button>
              </div>
            </div>
          </form>

          {incidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
              Nenhum incidente registrado.
            </div>
          ) : (
            <div className="space-y-3">
              {incidents.map((inc) => {
                const expanded = selectedIncidentId === inc.id;
                return (
                  <div
                    key={inc.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden"
                  >
                    <div className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${SEVERITY_BADGE[inc.severity]}`}>
                            {inc.severity}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">{inc.category}</span>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {inc.title}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{inc.summary}</p>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                          <span>Por {inc.createdByName}</span>
                          <span>·</span>
                          <span>{formatRelativeTime(inc.updatedAt ?? inc.createdAt)}</span>
                          {inc.affectedSlug && (
                            <>
                              <span>·</span>
                              <span className="font-mono">/{inc.affectedSlug}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={inc.status}
                          disabled={busy}
                          onChange={async (e) => {
                            const status = e.target.value as AdminIncidentStatus;
                            setBusy(true);
                            try {
                              await updateAdminIncidentStatus({
                                actor: currentUser,
                                actorRole: currentUserRole,
                                incidentId: inc.id,
                                status,
                              });
                              await loadAll();
                              if (expanded) {
                                setTimeline(await fetchIncidentTimeline(inc.id));
                              }
                            } catch (err) {
                              reportError(err, 'Erro ao atualizar status.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200"
                        >
                          <option value="open">Aberto</option>
                          <option value="investigating">Investigando</option>
                          <option value="mitigated">Mitigado</option>
                          <option value="closed">Encerrado</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void openIncidentDetails(inc.id)}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {expanded ? 'Ocultar' : 'Timeline & Evidências'}
                        </button>
                        {isBureaucrat && (
                          <button
                            type="button"
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await deleteAdminIncident({
                                  actor: currentUser,
                                  actorRole: currentUserRole,
                                  incidentId: inc.id,
                                });
                                if (expanded) setSelectedIncidentId(null);
                                await loadAll();
                              } catch (err) {
                                reportError(err, 'Erro ao remover incidente.');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            title="Excluir incidente (Burocrata)"
                            className="p-1.5 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-2.5">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                            <span>Subcoleção <code className="font-mono">/timeline</code> (append-only)</span>
                          </div>
                          <div className="flex gap-2">
                            <input
                              value={timelineNote}
                              onChange={(e) => setTimelineNote(e.target.value)}
                              placeholder="Registrar atualização imutável…"
                              className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623]"
                            />
                            <button
                              type="button"
                              disabled={busy || !timelineNote.trim()}
                              onClick={() => void handleAddTimeline(inc.id)}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                            >
                              Registrar
                            </button>
                          </div>
                          <ul className="space-y-1.5 max-h-56 overflow-y-auto">
                            {timeline.map((t) => (
                              <li key={t.id} className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-2 text-xs">
                                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                                  <span>{t.action}</span>
                                  <span>{formatRelativeTime(t.createdAt)}</span>
                                </div>
                                <div className="text-slate-800 dark:text-slate-200 mt-0.5">{t.note}</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">{t.actorName}</div>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-2.5">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                            <span>Subcoleção <code className="font-mono">/evidence</code></span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                            <input
                              value={evLabel}
                              onChange={(e) => setEvLabel(e.target.value)}
                              placeholder="Rótulo"
                              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623]"
                            />
                            <select
                              value={evKind}
                              onChange={(e) => setEvKind(e.target.value as AdminIncidentEvidence['kind'])}
                              className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623]"
                            >
                              <option value="url">URL</option>
                              <option value="revision">Revisão</option>
                              <option value="log">Log</option>
                              <option value="note">Nota</option>
                            </select>
                            <button
                              type="button"
                              disabled={busy || !evLabel.trim() || !evRef.trim()}
                              onClick={() => void handleAddEvidence(inc.id)}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                            >
                              Anexar
                            </button>
                          </div>
                          <input
                            value={evRef}
                            onChange={(e) => setEvRef(e.target.value)}
                            placeholder={evKind === 'url' ? 'https://...' : 'Referência ou trecho'}
                            className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623]"
                          />
                          <ul className="space-y-1.5 max-h-44 overflow-y-auto">
                            {evidence.map((ev) => (
                              <li key={ev.id} className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-2 text-xs flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="font-medium text-slate-800 dark:text-slate-200">
                                    {ev.label}{' '}
                                    <span className="font-mono text-[10px] text-slate-500">({ev.kind})</span>
                                  </div>
                                  {ev.kind === 'url' ? (
                                    <a
                                      href={ev.reference}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-mono text-[11px] text-blue-700 dark:text-blue-400 underline break-all"
                                    >
                                      {ev.reference}
                                    </a>
                                  ) : (
                                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                                      {ev.reference}
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setBusy(true);
                                    try {
                                      await deleteIncidentEvidence(inc.id, ev.id);
                                      setEvidence(await fetchIncidentEvidence(inc.id));
                                    } catch (err) {
                                      reportError(err, 'Erro ao excluir evidência.');
                                    } finally {
                                      setBusy(false);
                                    }
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : vaultTab === 'policies' ? (
        <div className="space-y-4">
          {isBureaucrat ? (
            <form
              onSubmit={handleSavePolicy}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {polEditing
                    ? `Editando "${polEditing.title}" (gerará revisão v${polEditing.version + 1})`
                    : 'Publicar política em admin_policies (com /revisions)'}
                </span>
                {polEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setPolEditing(null);
                      setPolTitle('');
                      setPolBody('');
                      setPolChangeNote('');
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                <input
                  value={polTitle}
                  onChange={(e) => setPolTitle(e.target.value)}
                  required
                  placeholder="Título da política"
                  className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                />
                <select
                  value={polScope}
                  onChange={(e) => setPolScope(e.target.value as AdminPolicy['scope'])}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                >
                  <option value="governance">Governança</option>
                  <option value="security">Segurança</option>
                  <option value="moderation">Moderação</option>
                  <option value="privacy">Privacidade / LGPD</option>
                  <option value="editorial">Editorial</option>
                </select>
                <select
                  value={polStatus}
                  onChange={(e) => setPolStatus(e.target.value as AdminPolicy['status'])}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                >
                  <option value="active">Ativa</option>
                  <option value="draft">Rascunho</option>
                  <option value="archived">Arquivada</option>
                </select>
              </div>
              <textarea
                value={polBody}
                onChange={(e) => setPolBody(e.target.value)}
                required
                rows={4}
                placeholder="Texto normativo interno…"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
              />
              <div className="flex flex-wrap gap-2">
                <input
                  value={polChangeNote}
                  onChange={(e) => setPolChangeNote(e.target.value)}
                  placeholder="Nota da revisão (opcional)"
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                >
                  {polEditing ? 'Salvar nova revisão' : 'Publicar política'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 dark:border-amber-800/70 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
              Somente burocratas podem criar, editar ou remover políticas internas. Administradores têm acesso somente leitura.
            </div>
          )}

          <div className="space-y-3">
            {policies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
                Nenhuma política interna cadastrada.
              </div>
            ) : (
              policies.map((pol) => {
                const expanded = selectedPolicyId === pol.id;
                return (
                  <div key={pol.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
                    <div className="p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                            v{pol.version}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-slate-500">{pol.scope}</span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{pol.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openPolicyRevisions(pol.id)}
                            className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {expanded ? 'Ocultar revisões' : 'Revisões'}
                          </button>
                          {isBureaucrat && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPolEditing(pol);
                                  setPolTitle(pol.title);
                                  setPolScope(pol.scope);
                                  setPolStatus(pol.status);
                                  setPolBody(pol.body);
                                  setPolChangeNote('');
                                }}
                                className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await deleteAdminPolicy({
                                      actor: currentUser,
                                      actorRole: currentUserRole,
                                      policyId: pol.id,
                                    });
                                    await loadAll();
                                  } catch (err) {
                                    reportError(err, 'Erro ao excluir política.');
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-4">{pol.body}</p>
                      <div className="text-[11px] text-slate-500">
                        Status: <span className="font-mono">{pol.status}</span> · Atualizado por {pol.updatedByName} · {formatRelativeTime(pol.updatedAt)}
                      </div>
                    </div>
                    {expanded && (
                      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] p-3.5 space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Subcoleção imutável <code className="font-mono">/revisions</code>
                        </div>
                        {policyRevisions.map((r) => (
                          <div key={r.id} className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-2.5 text-xs">
                            <div className="flex justify-between font-mono text-[10px] text-slate-500">
                              <span>v{r.version} · {r.editorName}</span>
                              <span>{formatRelativeTime(r.createdAt)}</span>
                            </div>
                            <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">{r.changeNote}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : vaultTab === 'watchlists' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateWatchlist} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] p-4 grid grid-cols-1 md:grid-cols-5 gap-2.5">
            <select
              value={wlKind}
              onChange={(e) => setWlKind(e.target.value as AdminWatchlistItem['targetKind'])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            >
              <option value="page">Página (slug)</option>
              <option value="user">Usuário (UID)</option>
              <option value="domain">Domínio</option>
              <option value="keyword">Palavra-chave</option>
            </select>
            <input
              value={wlValue}
              onChange={(e) => setWlValue(e.target.value)}
              required
              placeholder="Alvo monitorado"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            />
            <input
              value={wlReason}
              onChange={(e) => setWlReason(e.target.value)}
              required
              placeholder="Motivo"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            />
            <select
              value={wlRisk}
              onChange={(e) => setWlRisk(e.target.value as AdminWatchlistItem['riskLevel'])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            >
              <option value="low">Risco baixo</option>
              <option value="medium">Risco médio</option>
              <option value="high">Risco alto</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
            >
              Monitorar alvo
            </button>
          </form>

          <div className="space-y-2.5">
            {watchlists.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
                Nenhum item em monitoramento.
              </div>
            ) : (
              watchlists.map((w) => {
                const expanded = selectedWatchId === w.id;
                return (
                  <div key={w.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
                    <div className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${RISK_BADGE[w.riskLevel]}`}>
                            {w.riskLevel}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">{w.targetKind}</span>
                          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{w.targetValue}</span>
                          {!w.active && <span className="text-[10px] font-mono text-slate-400">(pausado)</span>}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">{w.reason}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await toggleAdminWatchlistItem({ watchId: w.id, active: !w.active });
                              await loadAll();
                            } catch (err) {
                              reportError(err, 'Erro ao alternar status.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {w.active ? 'Pausar' : 'Reativar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void openWatchlistNotes(w.id)}
                          className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Notas
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await deleteAdminWatchlistItem({
                                actor: currentUser,
                                actorRole: currentUserRole,
                                watchId: w.id,
                              });
                              await loadAll();
                            } catch (err) {
                              reportError(err, 'Erro ao remover item.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {expanded && (
                      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] p-3 space-y-2">
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Subcoleção <code className="font-mono">/notes</code>
                        </div>
                        <div className="flex gap-2">
                          <input
                            value={watchNoteInput}
                            onChange={(e) => setWatchNoteInput(e.target.value)}
                            placeholder="Adicionar observação interna…"
                            className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623]"
                          />
                          <button
                            type="button"
                            disabled={busy || !watchNoteInput.trim()}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await addWatchlistNote({
                                  actor: currentUser,
                                  watchId: w.id,
                                  note: watchNoteInput,
                                });
                                setWatchNoteInput('');
                                setWatchNotes(await fetchWatchlistNotes(w.id));
                              } catch (err) {
                                reportError(err, 'Erro ao salvar nota.');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                          >
                            Salvar
                          </button>
                        </div>
                        <ul className="space-y-1">
                          {watchNotes.map((n) => (
                            <li key={n.id} className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-2 text-xs flex items-start justify-between gap-2">
                              <div>
                                <div className="text-slate-800 dark:text-slate-200">{n.note}</div>
                                <div className="text-[10px] text-slate-500">{n.authorName} · {formatRelativeTime(n.createdAt)}</div>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteWatchlistNote(w.id, n.id);
                                  setWatchNotes(await fetchWatchlistNotes(w.id));
                                }}
                                className="p-1 text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : vaultTab === 'tasks' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateTask} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] p-4 space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <input
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                required
                placeholder="Título da tarefa em admin_internal_tasks"
                className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as AdminInternalTask['priority'])}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
              >
                <option value="low">Prioridade baixa</option>
                <option value="medium">Prioridade média</option>
                <option value="high">Prioridade alta</option>
                <option value="urgent">Urgente</option>
              </select>
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder="Descrição opcional"
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
              >
                Adicionar tarefa
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {tasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
                Nenhuma tarefa interna pendente.
              </div>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${PRIORITY_BADGE[t.priority]}`}>
                        {t.priority}
                      </span>
                      <span className={`text-sm font-medium ${t.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                        {t.title}
                      </span>
                    </div>
                    {t.description && <p className="text-xs text-slate-600 dark:text-slate-400">{t.description}</p>}
                    <div className="text-[11px] text-slate-500">
                      {t.createdByName} {t.dueDateIso ? `· Prazo: ${t.dueDateIso}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={t.status}
                      onChange={async (e) => {
                        const status = e.target.value as AdminInternalTask['status'];
                        setBusy(true);
                        try {
                          await updateAdminInternalTaskStatus(t.id, status);
                          await loadAll();
                        } catch (err) {
                          reportError(err, 'Erro ao atualizar tarefa.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17]"
                    >
                      <option value="todo">A fazer</option>
                      <option value="in_progress">Em andamento</option>
                      <option value="blocked">Bloqueada</option>
                      <option value="done">Concluída</option>
                    </select>
                    {isBureaucrat && (
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await deleteAdminInternalTask({
                              actor: currentUser,
                              actorRole: currentUserRole,
                              taskId: t.id,
                            });
                            await loadAll();
                          } catch (err) {
                            reportError(err, 'Erro ao excluir tarefa.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : vaultTab === 'audit' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateAuditEntry} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] p-4 grid grid-cols-1 md:grid-cols-5 gap-2.5">
            <input
              value={auditAction}
              onChange={(e) => setAuditAction(e.target.value)}
              placeholder="Ação (ex.: review.ok)"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            />
            <input
              value={auditSummary}
              onChange={(e) => setAuditSummary(e.target.value)}
              required
              placeholder="Resumo imutável para admin_audit_logs"
              className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            />
            <select
              value={auditSeverity}
              onChange={(e) => setAuditSeverity(e.target.value as AdminAuditLog['severity'])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
            >
              <option value="info">Info</option>
              <option value="warning">Aviso</option>
              <option value="critical">Crítico</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
            >
              Registrar log
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">Nenhum evento registrado.</div>
            ) : (
              auditLogs.map((l) => (
                <div key={l.id} className="p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {l.action}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">{l.summary}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {l.actorName} ({l.actorRole}) · alvo <span className="font-mono">{l.targetType}/{l.targetId}</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">{formatRelativeTime(l.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {!isBureaucrat ? (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 dark:border-amber-800/70 dark:bg-amber-950/30 p-6 text-center space-y-1">
              <Lock className="w-5 h-5 mx-auto text-amber-600 dark:text-amber-400" />
              <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Acesso exclusivo de Burocratas
              </div>
              <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
                A coleção <code className="font-mono">admin_system_snapshots</code> é bloqueada para leitura e escrita nas regras do Firestore.
              </p>
            </div>
          ) : (
            <>
              <form onSubmit={handleCreateSnapshot} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] p-4 space-y-2.5">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Métricas atuais: <strong>{pageCount}</strong> páginas · <strong>{userCount}</strong> colaboradores ·{' '}
                  <strong>{incidents.filter((i) => i.status !== 'closed').length}</strong> incidentes ativos
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    value={snapLabel}
                    onChange={(e) => setSnapLabel(e.target.value)}
                    required
                    placeholder="Rótulo do snapshot (ex.: Pré-migração 2026)"
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                  />
                  <input
                    value={snapSummary}
                    onChange={(e) => setSnapSummary(e.target.value)}
                    placeholder="Resumo opcional"
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Registrar snapshot</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {snapshots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
                    Nenhum snapshot administrativo salvo.
                  </div>
                ) : (
                  snapshots.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.label}</div>
                        {s.summary && <div className="text-xs text-slate-600 dark:text-slate-400">{s.summary}</div>}
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {s.pageCount} páginas · {s.userCount} usuários · {s.incidentCount} incidentes · {s.createdByName} · {formatRelativeTime(s.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await deleteAdminSystemSnapshot({
                              actor: currentUser,
                              actorRole: currentUserRole,
                              snapshotId: s.id,
                            });
                            await loadAll();
                          } catch (err) {
                            reportError(err, 'Erro ao excluir snapshot.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
