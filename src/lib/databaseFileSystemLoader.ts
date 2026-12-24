import {
  fetchFullDatabaseBackup,
  readTopLevelCollectionRecords,
  type BackupCollectionKey,
  type SerializedBackupRecord,
} from './databaseBackupService';
import {
  buildFirebaseFileSystem,
  type ExtraExplorerCollections,
  type OsExplorerTree,
} from './databaseFileSystem';

export interface FirebaseExplorerSnapshot {
  tree: OsExplorerTree;
  counts: Record<BackupCollectionKey, number>;
  totalDocuments: number;
  extraCounts: {
    live_presence: number;
    governance_bots: number;
    governance_bot_findings: number;
    admin_incidents: number;
    admin_policies: number;
    admin_audit_logs: number;
    admin_watchlists: number;
    admin_internal_tasks: number;
    admin_system_snapshots: number;
  };
}

/**
 * Loads Firestore collections & subcollections and builds the OS-style virtual filesystem
 * where collections are Folders and JSON records are classified as Text Files.
 */
export async function loadFirebaseExplorerSnapshot(input: {
  isBureaucrat: boolean;
  siteTitle?: string;
  onProgress?: (message: string) => void;
}): Promise<FirebaseExplorerSnapshot> {
  const { isBureaucrat, siteTitle, onProgress } = input;

  const baseBackup = await fetchFullDatabaseBackup(onProgress);

  onProgress?.('Carregando pastas adicionais do Firestore...');

  const extraCollections: ExtraExplorerCollections = {};
  const [
    livePresence,
    bots,
    findings,
    adminIncidents,
    adminPolicies,
    adminAuditLogs,
    adminWatchlists,
    adminInternalTasks,
    adminSystemSnapshots,
  ] = await Promise.all([
    readTopLevelCollectionRecords('live_presence').catch(() => [] as SerializedBackupRecord[]),
    isBureaucrat
      ? readTopLevelCollectionRecords('governance_bots').catch(() => [] as SerializedBackupRecord[])
      : Promise.resolve([] as SerializedBackupRecord[]),
    isBureaucrat
      ? readTopLevelCollectionRecords('governance_bot_findings').catch(
          () => [] as SerializedBackupRecord[]
        )
      : Promise.resolve([] as SerializedBackupRecord[]),
    readTopLevelCollectionRecords('admin_incidents').catch(() => [] as SerializedBackupRecord[]),
    readTopLevelCollectionRecords('admin_policies').catch(() => [] as SerializedBackupRecord[]),
    readTopLevelCollectionRecords('admin_audit_logs').catch(() => [] as SerializedBackupRecord[]),
    readTopLevelCollectionRecords('admin_watchlists').catch(() => [] as SerializedBackupRecord[]),
    readTopLevelCollectionRecords('admin_internal_tasks').catch(
      () => [] as SerializedBackupRecord[]
    ),
    isBureaucrat
      ? readTopLevelCollectionRecords('admin_system_snapshots').catch(
          () => [] as SerializedBackupRecord[]
        )
      : Promise.resolve([] as SerializedBackupRecord[]),
  ]);

  extraCollections.live_presence = livePresence;
  extraCollections.admin_incidents = adminIncidents;
  extraCollections.admin_policies = adminPolicies;
  extraCollections.admin_audit_logs = adminAuditLogs;
  extraCollections.admin_watchlists = adminWatchlists;
  extraCollections.admin_internal_tasks = adminInternalTasks;
  if (isBureaucrat) {
    extraCollections.governance_bots = bots;
    extraCollections.governance_bot_findings = findings;
    extraCollections.admin_system_snapshots = adminSystemSnapshots;
  }

  const tree = buildFirebaseFileSystem({
    datasets: baseBackup.datasets,
    extraCollections,
    isBureaucrat,
    siteTitle,
    generatedAtIso: new Date().toISOString(),
  });

  const extraTotal =
    livePresence.length +
    bots.length +
    findings.length +
    adminIncidents.length +
    adminPolicies.length +
    adminAuditLogs.length +
    adminWatchlists.length +
    adminInternalTasks.length +
    adminSystemSnapshots.length;

  return {
    tree,
    counts: baseBackup.counts,
    totalDocuments: baseBackup.totalDocuments + extraTotal,
    extraCounts: {
      live_presence: livePresence.length,
      governance_bots: bots.length,
      governance_bot_findings: findings.length,
      admin_incidents: adminIncidents.length,
      admin_policies: adminPolicies.length,
      admin_audit_logs: adminAuditLogs.length,
      admin_watchlists: adminWatchlists.length,
      admin_internal_tasks: adminInternalTasks.length,
      admin_system_snapshots: adminSystemSnapshots.length,
    },
  };
}
