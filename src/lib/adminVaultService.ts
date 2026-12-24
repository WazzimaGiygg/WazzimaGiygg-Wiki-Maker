import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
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
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_LIST_LIMIT = 80;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeText(raw: string, maxLen: number): string {
  return raw.replace(/\0/g, '').trim().slice(0, maxLen);
}

function sanitizeSafeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  if (cleaned && SAFE_ID_RE.test(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function sanitizeReference(raw: string, kind: AdminIncidentEvidence['kind']): string {
  const trimmed = sanitizeText(raw, 600);
  if (!trimmed) return '';
  if (kind === 'url') {
    if (/[\s"'<>]/.test(trimmed)) {
      throw new Error('A URL de evidência não pode conter espaços ou caracteres inválidos.');
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('A URL de evidência deve começar com https:// ou http://.');
      }
      return parsed.toString().slice(0, 600);
    } catch {
      throw new Error('Informe uma URL válida (https:// ou http://).');
    }
  }
  return trimmed;
}

function actorNameOf(user: User): string {
  return sanitizeText(user.displayName || user.email?.split('@')[0] || 'Staff', 80) || 'Staff';
}

function toTimestampOrNull(v: unknown): Timestamp | null {
  if (v && typeof v === 'object' && typeof (v as Timestamp).toMillis === 'function') {
    return v as Timestamp;
  }
  return null;
}

function actorRoleOf(role: GovernanceRole): 'admin' | 'bureaucrat' {
  return role === 'bureaucrat' ? 'bureaucrat' : 'admin';
}

// ---------------------------------------------------------------------------
// 1. admin_audit_logs (immutable append-only staff trail)
// ---------------------------------------------------------------------------

export async function fetchAdminAuditLogs(maxItems = MAX_LIST_LIMIT): Promise<AdminAuditLog[]> {
  try {
    const q = query(
      collection(db, 'admin_audit_logs'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(maxItems, 120))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        action: String(data.action ?? ''),
        targetType: (data.targetType as AdminAuditLog['targetType']) ?? 'system',
        targetId: String(data.targetId ?? ''),
        summary: String(data.summary ?? ''),
        severity: (data.severity as AdminAuditLog['severity']) ?? 'info',
        actorId: String(data.actorId ?? ''),
        actorName: String(data.actorName ?? 'Staff'),
        actorRole: data.actorRole === 'bureaucrat' ? 'bureaucrat' : 'admin',
        createdAt: toTimestampOrNull(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_audit_logs');
  }
}

export async function appendAdminAuditLog(input: {
  actor: User;
  actorRole: GovernanceRole;
  action: string;
  targetType: AdminAuditLog['targetType'];
  targetId: string;
  summary: string;
  severity?: AdminAuditLog['severity'];
}): Promise<void> {
  const payload = {
    action: sanitizeText(input.action, 80) || 'admin-action',
    targetType: input.targetType,
    targetId: sanitizeText(input.targetId, 128) || 'general',
    summary: sanitizeText(input.summary, 400) || 'Ação administrativa registrada.',
    severity: input.severity ?? 'info',
    actorId: input.actor.uid,
    actorName: actorNameOf(input.actor),
    actorRole: actorRoleOf(input.actorRole),
    createdAt: serverTimestamp(),
  };
  try {
    await addDoc(collection(db, 'admin_audit_logs'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'admin_audit_logs');
  }
}

async function tryAppendAudit(input: Parameters<typeof appendAdminAuditLog>[0]): Promise<void> {
  try {
    await appendAdminAuditLog(input);
  } catch {
    // Non-blocking audit trail write when secondary record creation already succeeded.
  }
}

// ---------------------------------------------------------------------------
// 2. admin_incidents + /timeline + /evidence
// ---------------------------------------------------------------------------

export async function fetchAdminIncidents(maxItems = MAX_LIST_LIMIT): Promise<AdminIncident[]> {
  try {
    const q = query(
      collection(db, 'admin_incidents'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(maxItems, 120))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        category: (data.category as AdminIncident['category']) ?? 'other',
        severity: (data.severity as AdminIncidentSeverity) ?? 'medium',
        status: (data.status as AdminIncidentStatus) ?? 'open',
        summary: String(data.summary ?? ''),
        affectedSlug: String(data.affectedSlug ?? ''),
        affectedUid: String(data.affectedUid ?? ''),
        assignedTo: String(data.assignedTo ?? ''),
        assignedToName: String(data.assignedToName ?? ''),
        createdBy: String(data.createdBy ?? ''),
        createdByName: String(data.createdByName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
        updatedAt: toTimestampOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_incidents');
  }
}

export async function createAdminIncident(input: {
  actor: User;
  actorRole: GovernanceRole;
  title: string;
  category: AdminIncident['category'];
  severity: AdminIncidentSeverity;
  summary: string;
  affectedSlug?: string;
  affectedUid?: string;
}): Promise<string> {
  const title = sanitizeText(input.title, 140);
  const summary = sanitizeText(input.summary, 2000);
  if (!title) throw new Error('Informe o título do incidente.');
  if (!summary) throw new Error('Informe o resumo do incidente.');

  const payload = {
    title,
    category: input.category,
    severity: input.severity,
    status: 'open' as AdminIncidentStatus,
    summary,
    affectedSlug: sanitizeText(input.affectedSlug ?? '', 128),
    affectedUid: sanitizeText(input.affectedUid ?? '', 128),
    assignedTo: input.actor.uid,
    assignedToName: actorNameOf(input.actor),
    createdBy: input.actor.uid,
    createdByName: actorNameOf(input.actor),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'admin_incidents'), payload);
    await addDoc(collection(db, 'admin_incidents', ref.id, 'timeline'), {
      incidentId: ref.id,
      action: 'created',
      note: `Incidente aberto com severidade ${input.severity}.`,
      actorId: input.actor.uid,
      actorName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'incident.create',
      targetType: 'incident',
      targetId: ref.id,
      summary: `Abriu incidente: ${title}`,
      severity: input.severity === 'critical' || input.severity === 'high' ? 'warning' : 'info',
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'admin_incidents');
  }
}

export async function updateAdminIncidentStatus(input: {
  actor: User;
  actorRole: GovernanceRole;
  incidentId: string;
  status: AdminIncidentStatus;
  note?: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.incidentId, 'inc');
  const path = `admin_incidents/${id}`;
  try {
    await updateDoc(doc(db, 'admin_incidents', id), {
      status: input.status,
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'admin_incidents', id, 'timeline'), {
      incidentId: id,
      action: `status:${input.status}`,
      note: sanitizeText(input.note || `Status alterado para ${input.status}.`, 1000),
      actorId: input.actor.uid,
      actorName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'incident.status',
      targetType: 'incident',
      targetId: id,
      summary: `Alterou status do incidente ${id} para ${input.status}`,
      severity: 'info',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminIncident(input: {
  actor: User;
  actorRole: GovernanceRole;
  incidentId: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.incidentId, 'inc');
  const path = `admin_incidents/${id}`;
  try {
    await deleteDoc(doc(db, 'admin_incidents', id));
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'incident.delete',
      targetType: 'incident',
      targetId: id,
      summary: `Removeu incidente ${id}`,
      severity: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchIncidentTimeline(
  incidentId: string
): Promise<AdminIncidentTimelineEntry[]> {
  const id = sanitizeSafeId(incidentId, 'inc');
  const path = `admin_incidents/${id}/timeline`;
  try {
    const q = query(collection(db, 'admin_incidents', id, 'timeline'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        incidentId: String(data.incidentId ?? id),
        action: String(data.action ?? ''),
        note: String(data.note ?? ''),
        actorId: String(data.actorId ?? ''),
        actorName: String(data.actorName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addIncidentTimelineEntry(input: {
  actor: User;
  incidentId: string;
  action: string;
  note: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.incidentId, 'inc');
  const note = sanitizeText(input.note, 1000);
  if (!note) throw new Error('Escreva uma anotação para a linha do tempo.');
  const path = `admin_incidents/${id}/timeline`;
  try {
    await addDoc(collection(db, 'admin_incidents', id, 'timeline'), {
      incidentId: id,
      action: sanitizeText(input.action || 'update', 60),
      note,
      actorId: input.actor.uid,
      actorName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchIncidentEvidence(incidentId: string): Promise<AdminIncidentEvidence[]> {
  const id = sanitizeSafeId(incidentId, 'inc');
  const path = `admin_incidents/${id}/evidence`;
  try {
    const q = query(collection(db, 'admin_incidents', id, 'evidence'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        incidentId: String(data.incidentId ?? id),
        label: String(data.label ?? ''),
        kind: (data.kind as AdminIncidentEvidence['kind']) ?? 'note',
        reference: String(data.reference ?? ''),
        addedBy: String(data.addedBy ?? ''),
        addedByName: String(data.addedByName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addIncidentEvidence(input: {
  actor: User;
  incidentId: string;
  label: string;
  kind: AdminIncidentEvidence['kind'];
  reference: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.incidentId, 'inc');
  const label = sanitizeText(input.label, 120);
  if (!label) throw new Error('Informe o rótulo da evidência.');
  const reference = sanitizeReference(input.reference, input.kind);
  if (!reference) throw new Error('Informe a referência da evidência.');
  const path = `admin_incidents/${id}/evidence`;
  try {
    await addDoc(collection(db, 'admin_incidents', id, 'evidence'), {
      incidentId: id,
      label,
      kind: input.kind,
      reference,
      addedBy: input.actor.uid,
      addedByName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteIncidentEvidence(incidentId: string, itemId: string): Promise<void> {
  const id = sanitizeSafeId(incidentId, 'inc');
  const eId = sanitizeSafeId(itemId, 'ev');
  const path = `admin_incidents/${id}/evidence/${eId}`;
  try {
    await deleteDoc(doc(db, 'admin_incidents', id, 'evidence', eId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// 3. admin_policies + /revisions (immutable revision history)
// ---------------------------------------------------------------------------

export async function fetchAdminPolicies(maxItems = MAX_LIST_LIMIT): Promise<AdminPolicy[]> {
  try {
    const q = query(
      collection(db, 'admin_policies'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(maxItems, 120))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        scope: (data.scope as AdminPolicy['scope']) ?? 'governance',
        status: (data.status as AdminPolicy['status']) ?? 'draft',
        version: typeof data.version === 'number' && data.version > 0 ? Math.floor(data.version) : 1,
        body: String(data.body ?? ''),
        updatedBy: String(data.updatedBy ?? ''),
        updatedByName: String(data.updatedByName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
        updatedAt: toTimestampOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_policies');
  }
}

export async function saveAdminPolicy(input: {
  actor: User;
  actorRole: GovernanceRole;
  existing?: AdminPolicy | null;
  id?: string;
  title: string;
  scope: AdminPolicy['scope'];
  status: AdminPolicy['status'];
  body: string;
  changeNote?: string;
}): Promise<string> {
  const title = sanitizeText(input.title, 140);
  const body = sanitizeText(input.body, 20000);
  if (!title) throw new Error('Informe o título da política interna.');
  if (!body) throw new Error('Informe o texto da política.');

  const isUpdate = Boolean(input.existing);
  const policyId = input.existing
    ? sanitizeSafeId(input.existing.id, 'pol')
    : sanitizeSafeId(input.id || title.toLowerCase(), 'pol');
  const nextVersion = input.existing ? input.existing.version + 1 : 1;
  const path = `admin_policies/${policyId}`;

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'admin_policies', policyId), {
        title,
        scope: input.scope,
        status: input.status,
        version: nextVersion,
        body,
        updatedBy: input.actor.uid,
        updatedByName: actorNameOf(input.actor),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'admin_policies', policyId), {
        title,
        scope: input.scope,
        status: input.status,
        version: 1,
        body,
        updatedBy: input.actor.uid,
        updatedByName: actorNameOf(input.actor),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await addDoc(collection(db, 'admin_policies', policyId, 'revisions'), {
      policyId,
      version: nextVersion,
      title,
      body,
      changeNote: sanitizeText(
        input.changeNote || (isUpdate ? `Revisão v${nextVersion}` : 'Versão inicial publicada'),
        300
      ),
      editorId: input.actor.uid,
      editorName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });

    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: isUpdate ? 'policy.update' : 'policy.create',
      targetType: 'policy',
      targetId: policyId,
      summary: `${isUpdate ? 'Atualizou' : 'Criou'} política "${title}" (v${nextVersion})`,
      severity: 'info',
    });

    return policyId;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAdminPolicy(input: {
  actor: User;
  actorRole: GovernanceRole;
  policyId: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.policyId, 'pol');
  const path = `admin_policies/${id}`;
  try {
    await deleteDoc(doc(db, 'admin_policies', id));
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'policy.delete',
      targetType: 'policy',
      targetId: id,
      summary: `Removeu política interna ${id}`,
      severity: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPolicyRevisions(policyId: string): Promise<AdminPolicyRevision[]> {
  const id = sanitizeSafeId(policyId, 'pol');
  const path = `admin_policies/${id}/revisions`;
  try {
    const q = query(collection(db, 'admin_policies', id, 'revisions'), orderBy('version', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        policyId: String(data.policyId ?? id),
        version: typeof data.version === 'number' ? Math.floor(data.version) : 1,
        title: String(data.title ?? ''),
        body: String(data.body ?? ''),
        changeNote: String(data.changeNote ?? ''),
        editorId: String(data.editorId ?? ''),
        editorName: String(data.editorName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// 4. admin_watchlists + /notes
// ---------------------------------------------------------------------------

export async function fetchAdminWatchlists(maxItems = MAX_LIST_LIMIT): Promise<AdminWatchlistItem[]> {
  try {
    const q = query(
      collection(db, 'admin_watchlists'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(maxItems, 120))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        targetKind: (data.targetKind as AdminWatchlistItem['targetKind']) ?? 'page',
        targetValue: String(data.targetValue ?? ''),
        reason: String(data.reason ?? ''),
        riskLevel: (data.riskLevel as AdminWatchlistItem['riskLevel']) ?? 'medium',
        active: Boolean(data.active),
        createdBy: String(data.createdBy ?? ''),
        createdByName: String(data.createdByName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
        updatedAt: toTimestampOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_watchlists');
  }
}

export async function createAdminWatchlistItem(input: {
  actor: User;
  actorRole: GovernanceRole;
  targetKind: AdminWatchlistItem['targetKind'];
  targetValue: string;
  reason: string;
  riskLevel: AdminWatchlistItem['riskLevel'];
}): Promise<string> {
  const targetValue = sanitizeText(input.targetValue, 160);
  const reason = sanitizeText(input.reason, 500);
  if (!targetValue) throw new Error('Informe o alvo de monitoramento.');
  if (!reason) throw new Error('Informe o motivo do monitoramento.');
  try {
    const ref = await addDoc(collection(db, 'admin_watchlists'), {
      targetKind: input.targetKind,
      targetValue,
      reason,
      riskLevel: input.riskLevel,
      active: true,
      createdBy: input.actor.uid,
      createdByName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'watchlist.create',
      targetType: 'watchlist',
      targetId: ref.id,
      summary: `Adicionou alvo monitorado (${input.targetKind}): ${targetValue}`,
      severity: input.riskLevel === 'high' ? 'warning' : 'info',
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'admin_watchlists');
  }
}

export async function toggleAdminWatchlistItem(input: {
  watchId: string;
  active: boolean;
}): Promise<void> {
  const id = sanitizeSafeId(input.watchId, 'wl');
  const path = `admin_watchlists/${id}`;
  try {
    await updateDoc(doc(db, 'admin_watchlists', id), {
      active: input.active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminWatchlistItem(input: {
  actor: User;
  actorRole: GovernanceRole;
  watchId: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.watchId, 'wl');
  const path = `admin_watchlists/${id}`;
  try {
    await deleteDoc(doc(db, 'admin_watchlists', id));
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'watchlist.delete',
      targetType: 'watchlist',
      targetId: id,
      summary: `Removeu item de monitoramento ${id}`,
      severity: 'info',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchWatchlistNotes(watchId: string): Promise<AdminWatchlistNote[]> {
  const id = sanitizeSafeId(watchId, 'wl');
  const path = `admin_watchlists/${id}/notes`;
  try {
    const q = query(collection(db, 'admin_watchlists', id, 'notes'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        watchId: String(data.watchId ?? id),
        note: String(data.note ?? ''),
        authorId: String(data.authorId ?? ''),
        authorName: String(data.authorName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addWatchlistNote(input: {
  actor: User;
  watchId: string;
  note: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.watchId, 'wl');
  const note = sanitizeText(input.note, 800);
  if (!note) throw new Error('Escreva uma nota antes de salvar.');
  const path = `admin_watchlists/${id}/notes`;
  try {
    await addDoc(collection(db, 'admin_watchlists', id, 'notes'), {
      watchId: id,
      note,
      authorId: input.actor.uid,
      authorName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWatchlistNote(watchId: string, noteId: string): Promise<void> {
  const id = sanitizeSafeId(watchId, 'wl');
  const nId = sanitizeSafeId(noteId, 'note');
  const path = `admin_watchlists/${id}/notes/${nId}`;
  try {
    await deleteDoc(doc(db, 'admin_watchlists', id, 'notes', nId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// 5. admin_internal_tasks
// ---------------------------------------------------------------------------

export async function fetchAdminInternalTasks(
  maxItems = MAX_LIST_LIMIT
): Promise<AdminInternalTask[]> {
  try {
    const q = query(
      collection(db, 'admin_internal_tasks'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(maxItems, 120))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        description: String(data.description ?? ''),
        priority: (data.priority as AdminInternalTask['priority']) ?? 'medium',
        status: (data.status as AdminInternalTask['status']) ?? 'todo',
        assignedTo: String(data.assignedTo ?? ''),
        assignedToName: String(data.assignedToName ?? ''),
        dueDateIso: String(data.dueDateIso ?? ''),
        createdBy: String(data.createdBy ?? ''),
        createdByName: String(data.createdByName ?? 'Staff'),
        createdAt: toTimestampOrNull(data.createdAt),
        updatedAt: toTimestampOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_internal_tasks');
  }
}

export async function createAdminInternalTask(input: {
  actor: User;
  actorRole: GovernanceRole;
  title: string;
  description?: string;
  priority: AdminInternalTask['priority'];
  dueDateIso?: string;
}): Promise<string> {
  const title = sanitizeText(input.title, 140);
  if (!title) throw new Error('Informe o título da tarefa.');
  const dueDateIso = input.dueDateIso && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDateIso)
    ? input.dueDateIso
    : '';
  try {
    const ref = await addDoc(collection(db, 'admin_internal_tasks'), {
      title,
      description: sanitizeText(input.description ?? '', 1200),
      priority: input.priority,
      status: 'todo' as AdminInternalTask['status'],
      assignedTo: input.actor.uid,
      assignedToName: actorNameOf(input.actor),
      dueDateIso,
      createdBy: input.actor.uid,
      createdByName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'task.create',
      targetType: 'task',
      targetId: ref.id,
      summary: `Criou tarefa interna: ${title}`,
      severity: 'info',
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'admin_internal_tasks');
  }
}

export async function updateAdminInternalTaskStatus(
  taskId: string,
  status: AdminInternalTask['status']
): Promise<void> {
  const id = sanitizeSafeId(taskId, 'task');
  const path = `admin_internal_tasks/${id}`;
  try {
    await updateDoc(doc(db, 'admin_internal_tasks', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminInternalTask(input: {
  actor: User;
  actorRole: GovernanceRole;
  taskId: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.taskId, 'task');
  const path = `admin_internal_tasks/${id}`;
  try {
    await deleteDoc(doc(db, 'admin_internal_tasks', id));
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'task.delete',
      targetType: 'task',
      targetId: id,
      summary: `Removeu tarefa interna ${id}`,
      severity: 'info',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// 6. admin_system_snapshots (bureaucrat-only immutable snapshots)
// ---------------------------------------------------------------------------

export async function fetchAdminSystemSnapshots(
  maxItems = 40
): Promise<AdminSystemSnapshot[]> {
  try {
    const q = query(
      collection(db, 'admin_system_snapshots'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(maxItems, 80))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        label: String(data.label ?? ''),
        summary: String(data.summary ?? ''),
        pageCount: typeof data.pageCount === 'number' ? Math.max(0, Math.floor(data.pageCount)) : 0,
        userCount: typeof data.userCount === 'number' ? Math.max(0, Math.floor(data.userCount)) : 0,
        incidentCount:
          typeof data.incidentCount === 'number' ? Math.max(0, Math.floor(data.incidentCount)) : 0,
        createdBy: String(data.createdBy ?? ''),
        createdByName: String(data.createdByName ?? 'Burocrata'),
        createdAt: toTimestampOrNull(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_system_snapshots');
  }
}

export async function createAdminSystemSnapshot(input: {
  actor: User;
  actorRole: GovernanceRole;
  label: string;
  summary: string;
  pageCount: number;
  userCount: number;
  incidentCount: number;
}): Promise<string> {
  const label = sanitizeText(input.label, 120);
  if (!label) throw new Error('Informe um rótulo para o snapshot.');
  try {
    const ref = await addDoc(collection(db, 'admin_system_snapshots'), {
      label,
      summary: sanitizeText(input.summary, 600),
      pageCount: Math.max(0, Math.floor(input.pageCount)),
      userCount: Math.max(0, Math.floor(input.userCount)),
      incidentCount: Math.max(0, Math.floor(input.incidentCount)),
      createdBy: input.actor.uid,
      createdByName: actorNameOf(input.actor),
      createdAt: serverTimestamp(),
    });
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'snapshot.create',
      targetType: 'system',
      targetId: ref.id,
      summary: `Registrou snapshot administrativo: ${label}`,
      severity: 'info',
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'admin_system_snapshots');
  }
}

export async function deleteAdminSystemSnapshot(input: {
  actor: User;
  actorRole: GovernanceRole;
  snapshotId: string;
}): Promise<void> {
  const id = sanitizeSafeId(input.snapshotId, 'snap');
  const path = `admin_system_snapshots/${id}`;
  try {
    await deleteDoc(doc(db, 'admin_system_snapshots', id));
    await tryAppendAudit({
      actor: input.actor,
      actorRole: input.actorRole,
      action: 'snapshot.delete',
      targetType: 'system',
      targetId: id,
      summary: `Excluiu snapshot administrativo ${id}`,
      severity: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
