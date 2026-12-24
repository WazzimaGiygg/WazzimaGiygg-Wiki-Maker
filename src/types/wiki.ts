import type { Timestamp } from 'firebase/firestore';

export type PageVisibility = 'public' | 'private';

export type WikiCategory = 'general' | 'guides' | 'reference' | 'projects' | 'drafts';

export const WIKI_CATEGORIES: { id: WikiCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'guides', label: 'Guides' },
  { id: 'reference', label: 'Reference' },
  { id: 'projects', label: 'Projects' },
  { id: 'drafts', label: 'Drafts' },
];

/**
 * Synchronized verbatim with firebase-blueprint.json schema boundaries and regex patterns.
 */
export const VALIDATION_LIMITS = {
  SLUG_MAX_LENGTH: 128,
  SLUG_PATTERN: /^[a-zA-Z0-9_-]+$/,
  TITLE_MAX_LENGTH: 160,
  CONTENT_MAX_LENGTH: 200000,
  CATEGORY_MAX_LENGTH: 40,
  CATEGORY_PATTERN: /^[a-z0-9-]+$/,
  TAGS_MAX_COUNT: 8,
  TAG_MAX_LENGTH: 32,
  AUTHOR_NAME_MAX_LENGTH: 80,
  SUMMARY_MAX_LENGTH: 200,
  COMMENT_BODY_MAX_LENGTH: 2000,
  PHOTO_URL_MAX_LENGTH: 500,
  EMAIL_MAX_LENGTH: 200,
  BLOCK_REASON_MAX_LENGTH: 300,
  LGPD_SUMMARY_MAX_LENGTH: 300,
  EXTENSION_NAME_MAX_LENGTH: 80,
  EXTENSION_DESCRIPTION_MAX_LENGTH: 300,
  EXTENSION_SITE_TITLE_MAX_LENGTH: 80,
  EXTENSION_THEME_ID_MAX_LENGTH: 40,
  EXTENSION_THEME_ID_PATTERN: /^[a-z0-9-]+$/,
  EXTENSION_FOOTER_TITLE_MAX_LENGTH: 80,
  EXTENSION_MIN_HEADINGS_MIN: 1,
  EXTENSION_MIN_HEADINGS_MAX: 10,
  EXTENSION_EXTERNAL_LINK_PREFIX_MAX_LENGTH: 300,
  HEADER_IMAGE_URL_MAX_LENGTH: 200000,
  HEADER_IMAGE_EXTERNAL_URL_MAX_LENGTH: 1000,
  RATING_MIN_SCORE: 1,
  RATING_MAX_SCORE: 5,
  RECENT_EDITORS_MAX_COUNT: 3,
  SOCKPUPPET_SUSPECTS_MAX_COUNT: 8,
  SOCKPUPPET_EVIDENCE_MAX_LENGTH: 2000,
  SOCKPUPPET_RESOLUTION_MAX_LENGTH: 1000,
  LGPD_REQUEST_DETAILS_MAX_LENGTH: 1000,
  LGPD_REQUEST_RESOLUTION_MAX_LENGTH: 500,
  ADMIN_THREAD_BODY_MAX_LENGTH: 4000,
  ADMIN_POST_BODY_MAX_LENGTH: 2000,
  EXTENSION_MAX_UPLOAD_MB_MIN: 1,
  EXTENSION_MAX_UPLOAD_MB_MAX: 25,
  EXTENSION_STORAGE_FOLDER_MAX_LENGTH: 64,
  EXTENSION_STORAGE_FOLDER_PATTERN: /^[a-z0-9][a-z0-9/_-]{0,62}$/,
  MEDIA_FILE_NAME_MAX_LENGTH: 160,
  MEDIA_ALT_TEXT_MAX_LENGTH: 200,
  MEDIA_STORAGE_PATH_MAX_LENGTH: 300,
  MEDIA_DOWNLOAD_URL_MAX_LENGTH: 1000,
  VERIFICATION_BADGE_MAX_LENGTH: 48,
  VERIFICATION_REQUEST_NOTE_MAX_LENGTH: 500,
  VERIFICATION_EVIDENCE_REF_MAX_LENGTH: 240,
  VERIFICATION_REVIEW_NOTE_MAX_LENGTH: 500,
  VERIFICATION_CLEARED_UIDS_MAX_COUNT: 8,
  NOTIFICATION_TITLE_MAX_LENGTH: 160,
  NOTIFICATION_MESSAGE_MAX_LENGTH: 600,
  NOTIFICATION_DEDUPE_KEY_MAX_LENGTH: 160,
  NOTIFICATION_RELATED_ID_MAX_LENGTH: 128,
  AUTH_META_MAX_LENGTH: 64,
  CERTIFICATION_SOURCE_URL_MAX_LENGTH: 1000,
  BOT_NAME_MAX_LENGTH: 80,
  BOT_DESCRIPTION_MAX_LENGTH: 300,
  BOT_FINDING_TITLE_MAX_LENGTH: 160,
  BOT_FINDING_SUMMARY_MAX_LENGTH: 600,
  BOT_FINDING_EVIDENCE_MAX_LENGTH: 1000,
  BOT_FINDING_FINGERPRINT_MAX_LENGTH: 160,
  BOT_FINDING_RESOLUTION_MAX_LENGTH: 500,
  EXTENSION_VANDALISM_THRESHOLD_MIN: 30,
  EXTENSION_VANDALISM_THRESHOLD_MAX: 95,
} as const;

export type GovernanceRole = 'member' | 'admin' | 'bureaucrat';
export type LgpdErasureMode = 'anonymize' | 'purge';

export type WikiExtensionId =
  | 'site-title'
  | 'site-theme'
  | 'toc'
  | 'references'
  | 'infoboxes'
  | 'reading-progress'
  | 'print-view'
  | 'random-article'
  | 'copy-link'
  | 'realtime-toasts'
  | 'page-discussion'
  | 'external-link-prefix'
  | 'article-ratings'
  | 'page-history'
  | 'page-source'
  | 'pdf-export'
  | 'zip-archive'
  | 'wiki-templates'
  | 'editor-toolbar'
  | 'ecosystem-portal'
  | 'quick-create'
  | 'sidebar-filter'
  | 'user-profiles'
  | 'pwa-install'
  | 'keyboard-shortcuts'
  | 'back-to-top'
  | 'footer-badges'
  | 'page-outline'
  | 'page-metadata'
  | 'page-index-views'
  | 'privacy-banner'
  | 'page-header-banner'
  | 'watchlist'
  | 'anti-chatbot-shield'
  | 'image-upload'
  | 'sidebar-navigation'
  | 'vandalism-alert'
  | 'seo-search-robots'
  | 'weather-forecast';

export type WikiExtensionCategory =
  | 'appearance'
  | 'reading'
  | 'navigation'
  | 'authoring'
  | 'collaboration';

export type WikiColorSchemePolicy = 'user' | 'light' | 'dark';

export interface WikiExtensionSettings {
  siteTitle?: string;
  themeId?: string;
  colorScheme?: WikiColorSchemePolicy;
  defaultExpanded?: boolean;
  minHeadings?: number;
  footerTitle?: string;
  showOutlineLink?: boolean;
  allowEditorToolbar?: boolean;
  allowAutoProfileCard?: boolean;
  showInNavbar?: boolean;
  showInSidebar?: boolean;
  excludeDiscussions?: boolean;
  showInHeader?: boolean;
  showToastFeedback?: boolean;
  notifyWhileEditing?: boolean;
  allowAnonymousRead?: boolean;
  autoExitOnNavigate?: boolean;
  externalLinkPrefix?: string;
  encodeTargetUrl?: boolean;
  blazePlanConfirmed?: boolean;
  maxUploadSizeMb?: number;
  storageFolder?: string;
  showRecentPages?: boolean;
  showRandomArticlesLink?: boolean;
  showCategoriesLink?: boolean;
  showTagManagementLink?: boolean;
  showSpecialPagesHubLink?: boolean;
  showEcosystemLink?: boolean;
  vandalismDeletionThreshold?: number;
  vandalismAutoInsertPreset?: boolean;
  vandalismAutoNotifyAdmins?: boolean;
  seoIndexingEnabled?: boolean;
  seoFollowLinks?: boolean;
  seoSnippetPolicy?: 'full' | 'standard' | 'minimal' | 'none';
  seoImagePreview?: 'large' | 'standard' | 'none';
  seoVideoPreview?: 'full' | 'short' | 'none';
  seoAllowNoArchive?: boolean;
  seoBlockAiTrainingMeta?: boolean;
  seoEnableGooglebot?: boolean;
  seoEnableBingbot?: boolean;
  seoEnableDuckDuckBot?: boolean;
  seoEnableApplebot?: boolean;
  seoEnableSlurp?: boolean;
  seoEnableYandex?: boolean;
  seoEnableBaidu?: boolean;
  seoEnableBraveAndPrivacyBots?: boolean;
  seoPrimaryLocale?: 'en_US' | 'pt_BR' | 'es_ES';
  seoCanonicalOrigin?: string;
  seoMetaDescription?: string;
  seoGoogleVerification?: string;
  seoBingVerification?: string;
  seoYandexVerification?: string;
  seoCrawlDelaySeconds?: number;
  weatherDefaultCity?: string;
  weatherDefaultLat?: number;
  weatherDefaultLon?: number;
  weatherUnit?: 'celsius' | 'fahrenheit';
  weatherForecastDays?: number;
  weatherShowInSidebar?: boolean;
  weatherShowWindAndHumidity?: boolean;
  weatherAutoRefreshMinutes?: number;
}

export interface WikiExtensionRecord {
  id: WikiExtensionId;
  scope: 'site';
  name: string;
  description: string;
  category: WikiExtensionCategory;
  enabled: boolean;
  sortOrder: number;
  settings: WikiExtensionSettings;
  updatedBy: string;
  updatedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ResolvedWikiExtension extends WikiExtensionRecord {
  persisted: boolean;
}

export interface AdminRecord {
  uid: string;
  role: 'admin' | 'bureaucrat';
  grantedBy?: string;
  createdAt: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BlockedUser {
  uid: string;
  displayName: string;
  reason: string;
  blockedBy: string;
  blockedByName: string;
  createdAt: Timestamp | null;
}

export interface LgpdErasureLog {
  id: string;
  targetUid: string;
  mode: LgpdErasureMode;
  summary: string;
  executedBy: string;
  executedByName: string;
  createdAt: Timestamp | null;
}

export type SockpuppetCaseStatus = 'open' | 'confirmed' | 'inconclusive' | 'dismissed';

export interface SockpuppetCase {
  id: string;
  title: string;
  masterUid: string;
  suspectedUids: string[];
  evidenceSummary: string;
  status: SockpuppetCaseStatus;
  resolutionNotes: string;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type LgpdRequestType = 'anonymize' | 'purge' | 'access' | 'correction';
export type LgpdRequestStatus = 'pending' | 'in-review' | 'completed' | 'rejected';

export interface LgpdRequest {
  id: string;
  requesterUid: string;
  requesterName: string;
  requestType: LgpdRequestType;
  details: string;
  status: LgpdRequestStatus;
  resolutionNote: string;
  reviewedBy: string;
  reviewedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AdminDiscussionCategory =
  | 'general'
  | 'sockpuppets'
  | 'lgpd'
  | 'policy'
  | 'incident';
export type AdminDiscussionStatus = 'open' | 'resolved' | 'archived';

export interface AdminDiscussionThread {
  id: string;
  title: string;
  category: AdminDiscussionCategory;
  body: string;
  status: AdminDiscussionStatus;
  isPinned: boolean;
  authorId: string;
  authorName: string;
  authorRole: 'admin' | 'bureaucrat';
  replyCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  lastActivityAt: Timestamp | null;
}

export interface AdminDiscussionPost {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string;
  authorRole: 'admin' | 'bureaucrat';
  body: string;
  createdAt: Timestamp | null;
}

export interface RecentEditorEntry {
  uid: string;
  name: string;
}

export interface WikiPage {
  slug: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  visibility: PageVisibility;
  isLocked: boolean;
  headerImageUrl?: string;
  authorId: string;
  authorName: string;
  lastEditorId: string;
  lastEditorName: string;
  recentEditors?: RecentEditorEntry[];
  version: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  isCertified?: boolean;
  certificationLevel?: 'imported-certified' | 'bureaucrat-certified';
  certifiedBy?: string;
  certifiedByName?: string;
  certifiedSourceUrl?: string;
  certifiedAt?: Timestamp | null;
}

export interface PageRevision {
  id: string;
  pageSlug: string;
  pageVisibility: PageVisibility;
  pageAuthorId: string;
  title: string;
  content: string;
  editorId: string;
  editorName: string;
  summary: string;
  version: number;
  createdAt: Timestamp | null;
}

export interface PageComment {
  id: string;
  pageSlug: string;
  pageVisibility: PageVisibility;
  pageAuthorId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: Timestamp | null;
}

export interface PageRating {
  id: string;
  pageSlug: string;
  pageVisibility: PageVisibility;
  pageAuthorId: string;
  userId: string;
  userName: string;
  score: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CollaboratorProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  personalPageSlug: string;
  discussionPageSlug: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AccountVerificationStatus =
  | 'unverified'
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'revoked';

export type AccountVerificationTier =
  | 'standard'
  | 'autoconfirmed'
  | 'trusted'
  | 'official';

export type AccountVerificationMethod =
  | 'none'
  | 'self-request'
  | 'admin-review'
  | 'institutional'
  | 'email-domain';

export type AccountSpiClearanceState = 'none' | 'cleared-alt' | 'flagged';

export interface AccountVerification {
  uid: string;
  displayName: string;
  status: AccountVerificationStatus;
  tier: AccountVerificationTier;
  badgeLabel: string;
  verificationMethod: AccountVerificationMethod;
  requestNote: string;
  evidenceRef: string;
  reviewNote: string;
  clearanceState: AccountSpiClearanceState;
  clearedWithUids: string[];
  reviewedBy: string;
  reviewedByName: string;
  requestedAt: Timestamp | null;
  verifiedAt?: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserEdit {
  id: string;
  editorId: string;
  pageSlug: string;
  pageTitle: string;
  pageVisibility: PageVisibility;
  summary: string;
  version: number;
  createdAt: Timestamp | null;
}

export interface WatchlistItem {
  id: string;
  userId: string;
  pageSlug: string;
  pageTitle: string;
  pageCategory: string;
  pageVisibility: PageVisibility;
  createdAt: Timestamp | null;
}

export type WikiMediaContentType =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/gif'
  | 'image/avif';

export interface WikiMediaAsset {
  id: string;
  scope: 'site';
  fileName: string;
  altText: string;
  downloadUrl: string;
  storagePath: string;
  contentType: WikiMediaContentType;
  sizeBytes: number;
  width: number;
  height: number;
  pageSlug: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAt: Timestamp | null;
}

export type UserNotificationKind =
  | 'watchlist'
  | 'discussion-edit'
  | 'discussion-comment'
  | 'admin-notice'
  | 'verification'
  | 'lgpd-update'
  | 'sockpuppet-suspect';

export type UserNotificationSeverity = 'info' | 'success' | 'warning' | 'critical';

export interface UserNotification {
  id: string;
  recipientUid: string;
  kind: UserNotificationKind;
  title: string;
  message: string;
  actorUid: string;
  actorName: string;
  pageSlug: string;
  pageTitle: string;
  targetVersion: number;
  severity: UserNotificationSeverity;
  dedupeKey: string;
  isRead: boolean;
  createdAt: Timestamp | null;
  readAt?: Timestamp | null;
}

export type AdminNotificationKind =
  | 'verification-request'
  | 'lgpd-request'
  | 'sockpuppet-alert'
  | 'admin-discussion'
  | 'vandalism-alert';

export type AdminNotificationSeverity = 'info' | 'warning' | 'critical';
export type AdminNotificationStatus = 'open' | 'acknowledged' | 'resolved';

export interface AdminNotification {
  id: string;
  scope: 'admins';
  kind: AdminNotificationKind;
  title: string;
  message: string;
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
  relatedId: string;
  severity: AdminNotificationSeverity;
  status: AdminNotificationStatus;
  acknowledgedBy: string;
  acknowledgedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export type GovernanceBotCategory =
  | 'moderation-abuse'
  | 'lgpd-sla'
  | 'editorial-integrity'
  | 'staff-integrity'
  | 'security-compliance';

export type GovernanceBotSeverity = 'info' | 'warning' | 'critical';

export type GovernanceBotFindingStatus = 'open' | 'acknowledged' | 'resolved' | 'dismissed';

export interface GovernanceBotConfig {
  id: string;
  scope: 'governance';
  name: string;
  description: string;
  category: GovernanceBotCategory;
  enabled: boolean;
  severityThreshold: GovernanceBotSeverity;
  autoAlertOnScan: boolean;
  lastRunBy: string;
  lastRunByName: string;
  lastFindingCount: number;
  updatedBy: string;
  updatedByName: string;
  lastRunAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface GovernanceBotFinding {
  id: string;
  botId: string;
  botName: string;
  category: GovernanceBotCategory;
  severity: GovernanceBotSeverity;
  status: GovernanceBotFindingStatus;
  fingerprint: string;
  title: string;
  summary: string;
  evidence: string;
  adminUid: string;
  adminName: string;
  targetUid: string;
  targetName: string;
  pageSlug: string;
  resolutionNote: string;
  reviewedBy: string;
  reviewedByName: string;
  detectedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type PageTab = 'read' | 'edit' | 'history' | 'comments' | 'source';
export type WorkspaceView =
  | 'page'
  | 'index'
  | 'recent'
  | 'tags'
  | 'categories'
  | 'explorer'
  | 'special'
  | 'appearance'
  | 'create'
  | 'import'
  | 'admin'
  | 'legal'
  | 'ecosystem'
  | 'comparison';

export type AdminIncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type AdminIncidentStatus = 'open' | 'investigating' | 'mitigated' | 'closed';

export interface AdminIncident {
  id: string;
  title: string;
  category: 'security' | 'vandalism' | 'privacy' | 'abuse' | 'infrastructure' | 'other';
  severity: AdminIncidentSeverity;
  status: AdminIncidentStatus;
  summary: string;
  affectedSlug: string;
  affectedUid: string;
  assignedTo: string;
  assignedToName: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminIncidentTimelineEntry {
  id: string;
  incidentId: string;
  action: string;
  note: string;
  actorId: string;
  actorName: string;
  createdAt: Timestamp | null;
}

export interface AdminIncidentEvidence {
  id: string;
  incidentId: string;
  label: string;
  kind: 'url' | 'revision' | 'log' | 'note';
  reference: string;
  addedBy: string;
  addedByName: string;
  createdAt: Timestamp | null;
}

export interface AdminPolicy {
  id: string;
  title: string;
  scope: 'moderation' | 'security' | 'privacy' | 'editorial' | 'governance';
  status: 'draft' | 'active' | 'archived';
  version: number;
  body: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminPolicyRevision {
  id: string;
  policyId: string;
  version: number;
  title: string;
  body: string;
  changeNote: string;
  editorId: string;
  editorName: string;
  createdAt: Timestamp | null;
}

export interface AdminAuditLog {
  id: string;
  action: string;
  targetType: 'page' | 'user' | 'incident' | 'policy' | 'watchlist' | 'task' | 'system' | 'extension';
  targetId: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical';
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  createdAt: Timestamp | null;
}

export interface AdminWatchlistItem {
  id: string;
  targetKind: 'page' | 'user' | 'domain' | 'keyword';
  targetValue: string;
  reason: string;
  riskLevel: 'low' | 'medium' | 'high';
  active: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminWatchlistNote {
  id: string;
  watchId: string;
  note: string;
  authorId: string;
  authorName: string;
  createdAt: Timestamp | null;
}

export interface AdminInternalTask {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in_progress' | 'blocked' | 'done';
  assignedTo: string;
  assignedToName: string;
  dueDateIso: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminSystemSnapshot {
  id: string;
  label: string;
  summary: string;
  pageCount: number;
  userCount: number;
  incidentCount: number;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
}
