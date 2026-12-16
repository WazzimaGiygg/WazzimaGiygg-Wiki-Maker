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
  const [livePresence, bots, findings] = await Promise.all([
    readTopLevelCollectionRecords('live_presence').catch(
      () => [] as SerializedBackupRecord[]
    ),
    isBureaucrat
      ? readTopLevelCollectionRecords('governance_bots').catch(
          () => [] as SerializedBackupRecord[]
        )
      : Promise.resolve([] as SerializedBackupRecord[]),
    isBureaucrat
      ? readTopLevelCollectionRecords('governance_bot_findings').catch(
          () => [] as SerializedBackupRecord[]
        )
      : Promise.resolve([] as SerializedBackupRecord[]),
  ]);

  extraCollections.live_presence = livePresence;
  if (isBureaucrat) {
    extraCollections.governance_bots = bots;
    extraCollections.governance_bot_findings = findings;
  }

  const tree = buildFirebaseFileSystem({
    datasets: baseBackup.datasets,
    extraCollections,
    isBureaucrat,
    siteTitle,
    generatedAtIso: new Date().toISOString(),
  });

  return {
    tree,
    counts: baseBackup.counts,
    totalDocuments:
      baseBackup.totalDocuments +
      livePresence.length +
      bots.length +
      findings.length,
    extraCounts: {
      live_presence: livePresence.length,
      governance_bots: bots.length,
      governance_bot_findings: findings.length,
    },
  };
}
