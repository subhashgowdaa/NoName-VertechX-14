import {
  DEFAULT_POLICY_SETTINGS,
  buildCompactReleasePayload,
  compileQuestionsForPaper,
  evaluatePaperRetrievalEligibility,
  evaluateQuorum,
} from '../domain/ghostPaperLogic';
import type {
  AuditCategory,
  AuditLogEntry,
  DashboardSummary,
  ExaminationCentre,
  OfflinePayloadEvaluation,
  OfflineSyncQueueItem,
  PaperRelease,
  QuestionItem,
  QuestionPaper,
  QuestionTopic,
  RetrievalEvaluationResult,
  SystemPolicySettings,
  TrusteeApprovalRecord,
  TrusteeProfile,
  UserRole,
  UserSession,
} from '../types/ghostPaper';

const DB_STORAGE_KEY = 'ghost_paper_frontend_store_v1';

interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  passwordSalt: string;
  passwordHash: string;
  assignedTrusteeId?: string;
  assignedCentreId?: string;
  createdAt: string;
}

interface FrontendDatabase {
  users: StoredUser[];
  sessions: Record<string, UserSession>;
  topics: QuestionTopic[];
  questions: QuestionItem[];
  papers: QuestionPaper[];
  trustees: TrusteeProfile[];
  releases: PaperRelease[];
  centres: ExaminationCentre[];
  auditLogs: AuditLogEntry[];
  settings: SystemPolicySettings;
}

function createEmptyDb(): FrontendDatabase {
  return {
    users: [],
    sessions: {},
    topics: [],
    questions: [],
    papers: [],
    trustees: [],
    releases: [],
    centres: [],
    auditLogs: [],
    settings: { ...DEFAULT_POLICY_SETTINGS },
  };
}

function loadDb(): FrontendDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) return createEmptyDb();
    const parsed = JSON.parse(raw) as Partial<FrontendDatabase>;
    return {
      ...createEmptyDb(),
      ...parsed,
      settings: { ...DEFAULT_POLICY_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createEmptyDb();
  }
}

function saveDb(db: FrontendDatabase): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota issues
  }
}

function nowUtcLabel(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function randomHex(byteLength = 8): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for environments without crypto.subtle
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).repeat(4);
}

function getRoleLabel(role: UserRole): string {
  if (role === 'admin') return 'System Administrator';
  if (role === 'trustee') return 'Release Trustee';
  return 'Examination Centre Controller';
}

function syncTopicCounts(db: FrontendDatabase): void {
  const counts = new Map<string, number>();
  for (const q of db.questions) {
    counts.set(q.topicId, (counts.get(q.topicId) ?? 0) + 1);
  }
  for (const topic of db.topics) {
    topic.questionCount = counts.get(topic.id) ?? 0;
  }
}

function appendAudit(
  db: FrontendDatabase,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): AuditLogEntry {
  const item: AuditLogEntry = {
    id: `LOG-${String(db.auditLogs.length + 1).padStart(4, '0')}`,
    timestamp: nowUtcLabel(),
    ...entry,
  };
  db.auditLogs.unshift(item);
  saveDb(db);
  return item;
}

function buildDashboardSummary(db: FrontendDatabase): DashboardSummary {
  const defaultZones = ['North Zone', 'South Zone', 'East Zone', 'West Zone', 'Central Zone'];
  const zoneMap = new Map<
    string,
    { zone: string; total: number; online: number; offline: number; verified: number }
  >();
  for (const zoneName of defaultZones) {
    zoneMap.set(zoneName, { zone: zoneName, total: 0, online: 0, offline: 0, verified: 0 });
  }

  let onlineCentres = 0;
  let offlineCentres = 0;
  let verifiedCentres = 0;

  for (const centre of db.centres) {
    if (!zoneMap.has(centre.zone)) {
      zoneMap.set(centre.zone, {
        zone: centre.zone,
        total: 0,
        online: 0,
        offline: 0,
        verified: 0,
      });
    }
    const z = zoneMap.get(centre.zone)!;
    z.total += 1;
    if (centre.networkStatus === 'online') {
      onlineCentres += 1;
      z.online += 1;
    } else {
      offlineCentres += 1;
      z.offline += 1;
    }
    if (centre.authStatus === 'verified') {
      verifiedCentres += 1;
      z.verified += 1;
    }
  }

  let pendingApprovalsCount = 0;
  for (const rel of db.releases) {
    if (!evaluateQuorum(rel.approvals, rel.requiredApprovals).thresholdReached) {
      pendingApprovalsCount += 1;
    }
  }

  return {
    totalCentres: db.centres.length,
    onlineCentres,
    offlineCentres,
    verifiedCentres,
    registeredQuestions: db.questions.length,
    topicCount: db.topics.length,
    generatedPapers: db.papers.length,
    activeTrustees: db.trustees.length,
    quorumRequired: db.settings.quorumRequired,
    pendingApprovalsCount,
    offlineTolerancePercent: db.settings.offlineTolerancePercent,
    maxOfflinePayloadBytes: db.settings.maxOfflinePayloadBytes,
    zones: Array.from(zoneMap.values()),
  };
}

function requireSession(db: FrontendDatabase, token: string | null): UserSession {
  if (!token || !db.sessions[token]) {
    const err = new Error('Authentication required. Please sign in.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  return db.sessions[token];
}

function buildApprovalsFromTrustees(db: FrontendDatabase): TrusteeApprovalRecord[] {
  return db.trustees.map((t) => ({
    trusteeId: t.id,
    trusteeNumber: t.trusteeNumber,
    name: t.name,
    title: t.title,
    status: 'pending',
    approvedAt: null,
    signatureFingerprint: null,
    comment: null,
  }));
}

export const localFrontendStore = {
  async getAuthStatus() {
    const db = loadDb();
    return {
      hasRegisteredUsers: db.users.length > 0,
      userCount: db.users.length,
    };
  },

  async getCurrentSession(token: string | null) {
    const db = loadDb();
    return { session: requireSession(db, token) };
  },

  async register(params: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    centreId?: string;
    trusteeTitle?: string;
  }) {
    const db = loadDb();
    if (!params.name.trim()) throw new Error('Full name is required.');
    if (!params.email.includes('@')) throw new Error('A valid email address is required.');
    if (params.password.length < 6) throw new Error('Password must be at least 6 characters.');

    const normalizedEmail = params.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }

    const userRole: UserRole =
      params.role === 'trustee' || params.role === 'centre' ? params.role : 'admin';
    const salt = randomHex(16);
    const passwordHash = await sha256Hex(`${salt}:${params.password}`);
    const userId = `USR-${randomHex(4).toUpperCase()}`;

    let assignedTrusteeId: string | undefined;
    let assignedCentreId: string | undefined;

    if (userRole === 'trustee') {
      const nextNum = db.trustees.length + 1;
      const trsId = `TRS-${String(nextNum).padStart(2, '0')}`;
      assignedTrusteeId = trsId;
      const keyHex = await sha256Hex(`${trsId}:${normalizedEmail}`);
      const trusteeProfile: TrusteeProfile = {
        id: trsId,
        trusteeNumber: `Trustee ${String(nextNum).padStart(2, '0')}`,
        name: params.name.trim(),
        email: normalizedEmail,
        title: params.trusteeTitle?.trim() || 'Authorized Release Trustee',
        keyFingerprint: `KEY-${keyHex.slice(0, 10).toUpperCase()}`,
        createdAt: nowUtcLabel(),
      };
      db.trustees.push(trusteeProfile);

      for (const rel of db.releases) {
        if (!rel.approvals.some((a) => a.trusteeId === trsId)) {
          rel.approvals.push({
            trusteeId: trusteeProfile.id,
            trusteeNumber: trusteeProfile.trusteeNumber,
            name: trusteeProfile.name,
            title: trusteeProfile.title,
            status: 'pending',
            approvedAt: null,
            signatureFingerprint: null,
            comment: null,
          });
          rel.totalTrustees = rel.approvals.length;
        }
      }
    }

    if (userRole === 'centre' && params.centreId?.trim()) {
      assignedCentreId = params.centreId.trim().toUpperCase();
    }

    const newUser: StoredUser = {
      id: userId,
      name: params.name.trim(),
      email: normalizedEmail,
      role: userRole,
      roleLabel: getRoleLabel(userRole),
      passwordSalt: salt,
      passwordHash,
      assignedTrusteeId,
      assignedCentreId,
      createdAt: nowUtcLabel(),
    };
    db.users.push(newUser);

    const token = randomHex(24);
    const session: UserSession = {
      id: newUser.id,
      name: newUser.name,
      role: newUser.role,
      roleLabel: newUser.roleLabel,
      email: newUser.email,
      assignedTrusteeId: newUser.assignedTrusteeId,
      assignedCentreId: newUser.assignedCentreId,
      authenticatedAt: nowUtcLabel(),
      token,
    };
    db.sessions[token] = session;

    appendAudit(db, {
      category: 'system',
      actor: newUser.name,
      actorRole: newUser.roleLabel,
      action: 'Registered new user account',
      target: newUser.email,
      outcome: 'success',
      details: `Account ${newUser.id} provisioned with role ${newUser.roleLabel}.`,
    });

    return { session };
  },

  async login(params: { email: string; password: string }) {
    const db = loadDb();
    const normalizedEmail = params.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email === normalizedEmail);
    if (!user) throw new Error('Invalid email or password.');

    const candidateHash = await sha256Hex(`${user.passwordSalt}:${params.password}`);
    if (candidateHash !== user.passwordHash) {
      throw new Error('Invalid email or password.');
    }

    const token = randomHex(24);
    const session: UserSession = {
      id: user.id,
      name: user.name,
      role: user.role,
      roleLabel: user.roleLabel,
      email: user.email,
      assignedTrusteeId: user.assignedTrusteeId,
      assignedCentreId: user.assignedCentreId,
      authenticatedAt: nowUtcLabel(),
      token,
    };
    db.sessions[token] = session;

    appendAudit(db, {
      category: 'system',
      actor: user.name,
      actorRole: user.roleLabel,
      action: 'Signed in to Ghost Paper portal',
      target: user.id,
      outcome: 'success',
      details: `Authenticated session for ${user.email}.`,
    });

    return { session };
  },

  async logout(token: string | null) {
    const db = loadDb();
    if (token && db.sessions[token]) {
      delete db.sessions[token];
      saveDb(db);
    }
    return { ok: true };
  },

  async getAdminDashboard(token: string | null) {
    const db = loadDb();
    requireSession(db, token);
    syncTopicCounts(db);
    return {
      summary: buildDashboardSummary(db),
      topics: db.topics,
      releases: db.releases,
      recentLogs: db.auditLogs.slice(0, 8),
    };
  },

  async getPapers(token: string | null) {
    const db = loadDb();
    requireSession(db, token);
    syncTopicCounts(db);
    return {
      papers: db.papers,
      topics: db.topics,
      questions: db.questions,
      totalRegisteredQuestions: db.questions.length,
    };
  },

  async createTopic(
    token: string | null,
    params: { code?: string; name: string; description?: string }
  ) {
    const db = loadDb();
    const session = requireSession(db, token);
    if (!params.name.trim()) throw new Error('Topic name is required.');

    const topicCode =
      params.code?.trim().toUpperCase() || `T${String(db.topics.length + 1).padStart(2, '0')}`;
    const topic: QuestionTopic = {
      id: `TOP-${String(db.topics.length + 1).padStart(2, '0')}-${randomHex(2).toUpperCase()}`,
      code: topicCode,
      name: params.name.trim(),
      description: params.description?.trim() || '',
      questionCount: 0,
      createdAt: nowUtcLabel(),
    };
    db.topics.push(topic);

    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Registered curriculum topic ${topic.code}`,
      target: topic.id,
      outcome: 'success',
      details: `Added topic "${topic.name}".`,
    });

    return { topic };
  },

  async addQuestions(
    token: string | null,
    params: {
      topicId: string;
      prompt?: string;
      difficulty?: 'foundational' | 'applied' | 'analytical';
      bulkPrompts?: string[];
    }
  ) {
    const db = loadDb();
    const session = requireSession(db, token);
    if (!params.topicId || !db.topics.some((t) => t.id === params.topicId)) {
      throw new Error('Select a valid registered curriculum topic.');
    }

    const promptsToInsert =
      Array.isArray(params.bulkPrompts) && params.bulkPrompts.length > 0
        ? params.bulkPrompts.map((p) => p.trim()).filter(Boolean)
        : params.prompt?.trim()
          ? [params.prompt.trim()]
          : [];

    if (promptsToInsert.length === 0) {
      throw new Error('Enter at least one question prompt.');
    }

    const created: QuestionItem[] = promptsToInsert.map((text) => ({
      id: `Q-${randomHex(4).toUpperCase()}`,
      topicId: params.topicId,
      prompt: text,
      difficulty: params.difficulty ?? 'applied',
      createdAt: nowUtcLabel(),
      createdBy: session.name,
    }));

    db.questions.unshift(...created);
    syncTopicCounts(db);

    const topicName = db.topics.find((t) => t.id === params.topicId)?.name ?? params.topicId;
    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Added ${created.length} question${created.length === 1 ? '' : 's'} to ${topicName}`,
      target: params.topicId,
      outcome: 'success',
      details: `Total registered questions: ${db.questions.length}.`,
    });

    return { added: created.length, totalQuestions: db.questions.length };
  },

  async generatePaper(
    token: string | null,
    params: {
      subject: string;
      examCode: string;
      questionCount?: number;
      durationMinutes?: number;
    }
  ) {
    const db = loadDb();
    const session = requireSession(db, token);
    if (!params.subject.trim() || !params.examCode.trim()) {
      throw new Error('Subject title and examination code are required.');
    }
    if (db.questions.length === 0) {
      throw new Error(
        'Add at least one curriculum topic and question before compiling an examination paper.'
      );
    }

    const requestedCount = Math.max(1, Number(params.questionCount ?? 90));
    const compiled = compileQuestionsForPaper({
      topics: db.topics,
      questions: db.questions,
      targetCount: Math.min(requestedCount, db.questions.length),
    });

    const nextNum = String(db.papers.length + 1).padStart(3, '0');
    const paperId = `GP-${new Date().getFullYear()}-${nextNum}`;
    const digest = await sha256Hex(paperId + compiled.selectedQuestionIds.join(','));

    const newPaper: QuestionPaper = {
      id: paperId,
      releaseId: null,
      subject: params.subject.trim(),
      examCode: params.examCode.trim().toUpperCase(),
      totalQuestions: compiled.selectedQuestionIds.length,
      topicCount: compiled.topicDistribution.length,
      durationMinutes: Math.max(30, Number(params.durationMinutes ?? 180)),
      encryptionScheme: 'AES-256-GCM + Shamir Key Wrap',
      packageHash: `sha256:${digest.slice(0, 16)}`,
      createdAt: nowUtcLabel(),
      questionIds: compiled.selectedQuestionIds,
      topicDistribution: compiled.topicDistribution,
    };

    db.papers.unshift(newPaper);

    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Compiled paper ${newPaper.id} (${newPaper.totalQuestions} questions)`,
      target: newPaper.id,
      outcome: 'success',
      details: `${newPaper.subject} across ${newPaper.topicCount} topics.`,
    });

    return { paper: newPaper };
  },

  async getTrustees(token: string | null) {
    const db = loadDb();
    requireSession(db, token);
    return {
      trustees: db.trustees,
      releases: db.releases,
      quorumRequired: db.settings.quorumRequired,
      totalTrusteesTarget: db.settings.totalTrusteesTarget,
    };
  },

  async registerTrustee(
    token: string | null,
    params: { name: string; email: string; title?: string }
  ) {
    const db = loadDb();
    const session = requireSession(db, token);
    if (!params.name.trim() || !params.email.includes('@')) {
      throw new Error('Trustee full name and valid email are required.');
    }

    const normalizedEmail = params.email.trim().toLowerCase();
    if (db.trustees.some((t) => t.email === normalizedEmail)) {
      throw new Error('A trustee with this email is already registered.');
    }

    const nextNum = db.trustees.length + 1;
    const digest = await sha256Hex(`${normalizedEmail}:${nextNum}`);
    const trustee: TrusteeProfile = {
      id: `TRS-${String(nextNum).padStart(2, '0')}`,
      trusteeNumber: `Trustee ${String(nextNum).padStart(2, '0')}`,
      name: params.name.trim(),
      email: normalizedEmail,
      title: params.title?.trim() || 'Authorized Release Trustee',
      keyFingerprint: `KEY-${digest.slice(0, 10).toUpperCase()}`,
      createdAt: nowUtcLabel(),
    };

    db.trustees.push(trustee);
    for (const rel of db.releases) {
      rel.approvals.push({
        trusteeId: trustee.id,
        trusteeNumber: trustee.trusteeNumber,
        name: trustee.name,
        title: trustee.title,
        status: 'pending',
        approvedAt: null,
        signatureFingerprint: null,
        comment: null,
      });
      rel.totalTrustees = rel.approvals.length;
    }

    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Registered ${trustee.trusteeNumber} (${trustee.name})`,
      target: trustee.id,
      outcome: 'success',
      details: `Key fingerprint ${trustee.keyFingerprint}.`,
    });

    return { trustee };
  },

  async createRelease(
    token: string | null,
    params: { paperId: string; scheduledReleaseTime?: string; openWindowImmediately?: boolean }
  ) {
    const db = loadDb();
    const session = requireSession(db, token);
    const paper = db.papers.find((p) => p.id === params.paperId);
    if (!paper) throw new Error('Select a valid compiled examination paper.');

    if (db.trustees.length < db.settings.quorumRequired) {
      throw new Error(
        `Register at least ${db.settings.quorumRequired} trustees before scheduling a release (currently ${db.trustees.length}).`
      );
    }

    const nextNum = String(db.releases.length + 1).padStart(3, '0');
    const releaseId = `EXAM-${new Date().getFullYear()}-${nextNum}`;
    const approvals = buildApprovalsFromTrustees(db);
    const macDigest = await sha256Hex(`${releaseId}:${paper.id}`);

    const payloadEval = buildCompactReleasePayload({
      centreId: 'CTR-000',
      releaseId,
      paperId: paper.id,
      windowEpoch: `${Math.floor(Date.now() / 1000)}`,
      quorumProof: `Q0/${approvals.length}`,
      hmacTag: macDigest.slice(0, 48),
      maxBytes: db.settings.maxOfflinePayloadBytes,
    });

    const release: PaperRelease = {
      id: releaseId,
      paperId: paper.id,
      subject: paper.subject,
      scheduledReleaseTime: params.scheduledReleaseTime?.trim() || nowUtcLabel(),
      windowState: params.openWindowImmediately ? 'active_window' : 'scheduled',
      requiredApprovals: db.settings.quorumRequired,
      totalTrustees: approvals.length,
      approvals,
      trustedTimeVerified: Boolean(params.openWindowImmediately),
      offlinePackageBytes: payloadEval.totalBytes,
      createdAt: nowUtcLabel(),
    };

    paper.releaseId = release.id;
    db.releases.unshift(release);

    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Scheduled release ${release.id} for paper ${paper.id}`,
      target: release.id,
      outcome: 'success',
      details: `Quorum threshold ${release.requiredApprovals} of ${release.totalTrustees}; offline token ${release.offlinePackageBytes} bytes.`,
    });

    return { release };
  },

  async approveRelease(
    token: string | null,
    releaseId: string,
    params: {
      trusteeId: string;
      decision: 'approved' | 'rejected';
      comment?: string;
      signingSecret: string;
    }
  ) {
    const db = loadDb();
    requireSession(db, token);

    const release = db.releases.find((r) => r.id === releaseId);
    if (!release) throw new Error('Release ID not found.');
    if (!params.trusteeId) throw new Error('Trustee ID is required.');
    if (!params.signingSecret || params.signingSecret.trim().length < 4) {
      throw new Error('Enter a trustee signing passphrase (min 4 characters).');
    }

    const record = release.approvals.find((a) => a.trusteeId === params.trusteeId);
    if (!record) throw new Error('Trustee not assigned to this release.');

    const finalDecision = params.decision === 'rejected' ? 'rejected' : 'approved';
    const sig = await sha256Hex(
      `${release.id}:${record.trusteeId}:${finalDecision}:${params.signingSecret.trim()}`
    );

    record.status = finalDecision;
    record.approvedAt = nowUtcLabel();
    record.signatureFingerprint = `HMAC-SHA256:${sig.slice(0, 12).toUpperCase()}`;
    record.comment =
      params.comment?.trim() ||
      (finalDecision === 'approved'
        ? 'Cryptographic approval recorded.'
        : 'Release withheld by trustee.');

    const quorum = evaluateQuorum(release.approvals, release.requiredApprovals);
    if (quorum.thresholdReached && release.trustedTimeVerified && release.windowState === 'scheduled') {
      release.windowState = 'active_window';
    }

    appendAudit(db, {
      category: 'approval',
      actor: `${record.name} (${record.trusteeId})`,
      actorRole: 'Trustee',
      action:
        finalDecision === 'approved'
          ? `Submitted approval (${quorum.approvedCount} / ${quorum.totalTrustees})`
          : 'Withheld / rejected release',
      target: release.id,
      outcome: finalDecision === 'approved' ? 'success' : 'blocked',
      details: `${record.signatureFingerprint} · ${quorum.thresholdReached ? 'Quorum threshold reached' : `${quorum.approvedCount}/${quorum.totalTrustees} approvals`}.`,
    });

    return { release, quorum };
  },

  async toggleReleaseWindow(token: string | null, releaseId: string, open: boolean) {
    const db = loadDb();
    const session = requireSession(db, token);
    const release = db.releases.find((r) => r.id === releaseId);
    if (!release) throw new Error('Release not found.');

    release.trustedTimeVerified = Boolean(open);
    release.windowState = open ? 'active_window' : 'scheduled';

    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: open ? 'Opened trusted-time release window' : 'Locked trusted-time release window',
      target: release.id,
      outcome: 'success',
      details: `Release ${release.id} window state set to ${release.windowState}.`,
    });

    return { release };
  },

  async getCentres(
    token: string | null,
    params: {
      search?: string;
      network?: string;
      auth?: string;
      zone?: string;
      page?: number;
      pageSize?: number;
    }
  ) {
    const db = loadDb();
    requireSession(db, token);

    const search = (params.search ?? '').trim().toLowerCase();
    const network = params.network ?? 'all';
    const auth = params.auth ?? 'all';
    const zone = params.zone ?? 'all';
    const page = Math.max(1, Number(params.page ?? 1));
    const pageSize = Math.min(50, Math.max(5, Number(params.pageSize ?? 12)));

    const filtered = db.centres.filter((c) => {
      if (network !== 'all' && c.networkStatus !== network) return false;
      if (auth !== 'all' && c.authStatus !== auth) return false;
      if (zone !== 'all' && c.zone !== zone) return false;
      if (search) {
        const hay = `${c.id} ${c.name} ${c.city} ${c.assignedPaperId ?? ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    return {
      centres: filtered.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
      counts: {
        all: db.centres.length,
        online: db.centres.filter((c) => c.networkStatus === 'online').length,
        offline: db.centres.filter((c) => c.networkStatus === 'offline').length,
        verified: db.centres.filter((c) => c.authStatus === 'verified').length,
        unverified: db.centres.filter((c) => c.authStatus === 'unverified').length,
      },
    };
  },

  async createCentre(
    token: string | null,
    params: { id?: string; name: string; city: string; zone: string; assignedReleaseId?: string }
  ) {
    const db = loadDb();
    const session = requireSession(db, token);
    if (!params.name.trim() || !params.city.trim()) {
      throw new Error('Centre institution name and city are required.');
    }

    const centreId =
      params.id?.trim().toUpperCase() || `CTR-${String(db.centres.length + 1).padStart(3, '0')}`;
    if (db.centres.some((c) => c.id === centreId)) {
      throw new Error(`Centre ${centreId} is already registered.`);
    }

    const release = params.assignedReleaseId
      ? db.releases.find((r) => r.id === params.assignedReleaseId) ?? null
      : null;
    const certDigest = await sha256Hex(centreId + params.name.trim());

    const centre: ExaminationCentre = {
      id: centreId,
      name: params.name.trim(),
      city: params.city.trim(),
      zone: params.zone.trim() || 'North Zone',
      authStatus: 'unverified',
      networkStatus: 'online',
      assignedPaperId: release ? release.paperId : null,
      assignedReleaseId: release ? release.id : null,
      examinationSubject: release ? release.subject : null,
      retrievalStatus: 'not_retrieved',
      lastSyncAt: null,
      credentialFingerprint: `CERT-${certDigest.slice(0, 8).toUpperCase()}`,
      createdAt: nowUtcLabel(),
    };

    db.centres.unshift(centre);

    appendAudit(db, {
      category: 'centre_auth',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Registered examination centre ${centre.id}`,
      target: centre.id,
      outcome: 'success',
      details: `${centre.name}, ${centre.city} (${centre.zone}).`,
    });

    return { centre };
  },

  async getCentre(token: string | null, id: string) {
    const db = loadDb();
    requireSession(db, token);
    const centre = db.centres.find((c) => c.id.toUpperCase() === id.toUpperCase());
    if (!centre) throw new Error('Examination centre not found.');

    const release = centre.assignedReleaseId
      ? db.releases.find((r) => r.id === centre.assignedReleaseId) ?? null
      : null;
    const quorum = release ? evaluateQuorum(release.approvals, release.requiredApprovals) : null;
    return { centre, release, quorum };
  },

  async assignReleaseToCentre(token: string | null, centreId: string, releaseId: string) {
    const db = loadDb();
    const session = requireSession(db, token);
    const centre = db.centres.find((c) => c.id.toUpperCase() === centreId.toUpperCase());
    if (!centre) throw new Error('Centre not found.');
    const release = db.releases.find((r) => r.id === releaseId);
    if (!release) throw new Error('Select a valid release ID.');

    centre.assignedReleaseId = release.id;
    centre.assignedPaperId = release.paperId;
    centre.examinationSubject = release.subject;
    centre.retrievalStatus = 'not_retrieved';

    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Assigned release ${release.id} (${release.paperId}) to ${centre.id}`,
      target: centre.id,
      outcome: 'success',
      details: `Subject: ${release.subject}.`,
    });

    return { centre };
  },

  async verifyCentre(token: string | null, params: { centreId: string; credentialCode: string }) {
    const db = loadDb();
    const session = requireSession(db, token);
    const centre = db.centres.find((c) => c.id.toUpperCase() === params.centreId.toUpperCase());
    if (!centre) throw new Error('Centre ID not found in registry.');

    if (!params.credentialCode || params.credentialCode.trim() !== centre.credentialFingerprint) {
      throw new Error(
        `Credential fingerprint mismatch. Expected ${centre.credentialFingerprint} for ${centre.id}.`
      );
    }

    centre.authStatus = 'verified';
    centre.lastSyncAt = nowUtcLabel();

    appendAudit(db, {
      category: 'centre_auth',
      actor: session.name,
      actorRole: session.roleLabel,
      action: `Verified credentials for centre ${centre.id}`,
      target: centre.id,
      outcome: 'success',
      details: `Fingerprint ${centre.credentialFingerprint} validated.`,
    });

    return { centre };
  },

  async setCentreNetwork(
    token: string | null,
    centreId: string,
    networkStatus: 'online' | 'offline'
  ) {
    const db = loadDb();
    requireSession(db, token);
    const centre = db.centres.find((c) => c.id.toUpperCase() === centreId.toUpperCase());
    if (!centre) throw new Error('Centre not found.');

    centre.networkStatus = networkStatus === 'offline' ? 'offline' : 'online';
    if (centre.networkStatus === 'online') {
      centre.lastSyncAt = nowUtcLabel();
    }

    appendAudit(db, {
      category: 'offline_sync',
      actor: centre.id,
      actorRole: 'Network Telemetry',
      action: `Centre transitioned to ${centre.networkStatus.toUpperCase()}`,
      target: centre.id,
      outcome: 'success',
      details:
        centre.networkStatus === 'offline'
          ? 'Connection dropped; live paper retrieval suspended.'
          : 'Connectivity restored.',
    });

    return { centre };
  },

  async retrievePaper(
    token: string | null,
    params: { centreId: string; releaseId?: string; clientOnline: boolean }
  ): Promise<{
    authorized: boolean;
    error?: string;
    evaluation?: RetrievalEvaluationResult;
    centre?: ExaminationCentre;
    release?: PaperRelease;
    paperManifest?: {
      paperId: string;
      subject: string;
      examCode: string;
      totalQuestions: number;
      durationMinutes: number;
      encryptionScheme: string;
      packageHash: string;
      watermarkedForCentre: string;
      issuedAt: string;
      topicDistribution: Array<{ topicId: string; topicName: string; count: number }>;
      questions: Array<{ number: number; id: string; prompt: string; difficulty: string }>;
    };
  }> {
    const db = loadDb();
    requireSession(db, token);

    const centre = db.centres.find((c) => c.id.toUpperCase() === params.centreId.toUpperCase());
    if (!centre) return { authorized: false, error: 'Examination centre not found.' };

    const targetReleaseId = params.releaseId ?? centre.assignedReleaseId;
    const release = targetReleaseId
      ? db.releases.find((r) => r.id === targetReleaseId)
      : undefined;
    if (!release) {
      return {
        authorized: false,
        error: `Centre ${centre.id} has no assigned paper release. Assign a release first.`,
      };
    }

    const paper = db.papers.find((p) => p.id === release.paperId);
    if (!paper) return { authorized: false, error: 'Compiled paper record not found.' };

    const evaluation = evaluatePaperRetrievalEligibility({
      centre,
      release,
      isOnline: params.clientOnline !== false,
      enforceTrustedTimeGate: db.settings.enforceTrustedTimeGate,
    });

    if (!evaluation.authorized) {
      centre.retrievalStatus = 'blocked';
      appendAudit(db, {
        category: 'security_block',
        actor: centre.id,
        actorRole: 'Examination Centre',
        action: `Blocked retrieval for ${paper.id}`,
        target: release.id,
        outcome: 'blocked',
        details: evaluation.reason,
      });
      return { authorized: false, evaluation, centre, release };
    }

    centre.retrievalStatus = 'authorized';
    centre.lastSyncAt = nowUtcLabel();
    const paperQuestions = db.questions.filter((q) => paper.questionIds.includes(q.id));

    appendAudit(db, {
      category: 'retrieval',
      actor: centre.id,
      actorRole: 'Examination Centre',
      action: `Authorized retrieval of paper ${paper.id}`,
      target: release.id,
      outcome: 'success',
      details: `Delivered ${paper.totalQuestions}-question package (${paper.encryptionScheme}).`,
    });

    return {
      authorized: true,
      evaluation,
      centre,
      release,
      paperManifest: {
        paperId: paper.id,
        subject: paper.subject,
        examCode: paper.examCode,
        totalQuestions: paper.totalQuestions,
        durationMinutes: paper.durationMinutes,
        encryptionScheme: paper.encryptionScheme,
        packageHash: paper.packageHash,
        watermarkedForCentre: centre.id,
        issuedAt: nowUtcLabel(),
        topicDistribution: paper.topicDistribution,
        questions: paperQuestions.map((q, idx) => ({
          number: idx + 1,
          id: q.id,
          prompt: q.prompt,
          difficulty: q.difficulty,
        })),
      },
    };
  },

  async generateOfflinePackage(
    token: string | null,
    params: { centreId: string; releaseId?: string; extraField?: string }
  ): Promise<{
    payloadEvaluation: OfflinePayloadEvaluation;
    centre?: ExaminationCentre;
    release?: PaperRelease;
    withinBudget: boolean;
    error?: string;
  }> {
    const db = loadDb();
    requireSession(db, token);

    const centre = db.centres.find((c) => c.id.toUpperCase() === params.centreId.toUpperCase());
    if (!centre) throw new Error('Select a registered examination centre first.');

    const relId = params.releaseId ?? centre.assignedReleaseId;
    const release = relId ? db.releases.find((r) => r.id === relId) : undefined;
    if (!release) throw new Error(`Centre ${centre.id} has no assigned paper release.`);

    const quorum = evaluateQuorum(release.approvals, release.requiredApprovals);
    const approvedMask = release.approvals
      .map((a, i) => (a.status === 'approved' ? `T${i + 1}` : ''))
      .filter(Boolean)
      .join('+');

    const windowEpoch = String(Math.floor(Date.now() / 1000));
    const quorumProof = `Q${quorum.approvedCount}/${quorum.totalTrustees}${approvedMask ? `:${approvedMask}` : ''}`;
    const macDigest = await sha256Hex(`${centre.id}:${release.id}:${release.paperId}:${windowEpoch}`);

    const payloadEvaluation = buildCompactReleasePayload({
      centreId: centre.id,
      releaseId: release.id,
      paperId: release.paperId,
      windowEpoch,
      quorumProof,
      hmacTag: macDigest.slice(0, 48),
      maxBytes: db.settings.maxOfflinePayloadBytes,
      extraField: params.extraField?.trim() || undefined,
    });

    if (!payloadEvaluation.withinBudget) {
      appendAudit(db, {
        category: 'security_block',
        actor: 'Payload Size Enforcer',
        actorRole: 'Offline Gateway',
        action: `Rejected oversized offline package (${payloadEvaluation.totalBytes} B > ${payloadEvaluation.maxBytes} B)`,
        target: centre.id,
        outcome: 'blocked',
        details: `Payload exceeded strict ${payloadEvaluation.maxBytes}-byte transmission limit.`,
      });
      return {
        payloadEvaluation,
        centre,
        release,
        withinBudget: false,
        error: `Offline payload (${payloadEvaluation.totalBytes} bytes) exceeds ${payloadEvaluation.maxBytes}-byte limit.`,
      };
    }

    return {
      payloadEvaluation,
      centre,
      release,
      withinBudget: true,
    };
  },

  async syncOfflineQueue(
    token: string | null,
    params: { centreId: string; queuedItems: OfflineSyncQueueItem[] }
  ) {
    const db = loadDb();
    requireSession(db, token);
    const centre = db.centres.find((c) => c.id.toUpperCase() === params.centreId.toUpperCase());
    if (!centre) throw new Error('Examination centre not found.');

    const count = Array.isArray(params.queuedItems) ? params.queuedItems.length : 0;
    centre.networkStatus = 'online';
    centre.lastSyncAt = nowUtcLabel();

    appendAudit(db, {
      category: 'offline_sync',
      actor: centre.id,
      actorRole: 'Offline Sync Engine',
      action: `Synchronized ${count} queued offline record${count === 1 ? '' : 's'}`,
      target: centre.id,
      outcome: 'success',
      details:
        count > 0
          ? `Reconciled queued events: ${params.queuedItems.map((q) => q.eventType).join(', ')}.`
          : 'Verified metadata parity after reconnection.',
    });

    return {
      syncedAt: centre.lastSyncAt,
      syncedCount: count,
      centre,
    };
  },

  async getAuditLogs(
    token: string | null,
    params: { category?: AuditCategory | 'all'; search?: string }
  ) {
    const db = loadDb();
    requireSession(db, token);

    const category = params.category ?? 'all';
    const search = (params.search ?? '').trim().toLowerCase();
    const logs = db.auditLogs.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (search) {
        const hay = `${entry.actor} ${entry.action} ${entry.target} ${entry.details}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return { logs, total: logs.length };
  },

  async getSettings(token: string | null) {
    const db = loadDb();
    requireSession(db, token);
    return { settings: db.settings };
  },

  async updateSettings(token: string | null, settings: SystemPolicySettings) {
    const db = loadDb();
    const session = requireSession(db, token);

    const nextSettings: SystemPolicySettings = {
      quorumRequired: Math.max(1, Math.min(10, Number(settings.quorumRequired ?? db.settings.quorumRequired))),
      totalTrusteesTarget: Math.max(
        1,
        Math.min(10, Number(settings.totalTrusteesTarget ?? db.settings.totalTrusteesTarget))
      ),
      maxOfflinePayloadBytes: Math.max(
        64,
        Math.min(512, Number(settings.maxOfflinePayloadBytes ?? db.settings.maxOfflinePayloadBytes))
      ),
      offlineTolerancePercent: Math.max(
        0,
        Math.min(100, Number(settings.offlineTolerancePercent ?? db.settings.offlineTolerancePercent))
      ),
      enforceTrustedTimeGate:
        typeof settings.enforceTrustedTimeGate === 'boolean'
          ? settings.enforceTrustedTimeGate
          : db.settings.enforceTrustedTimeGate,
    };

    db.settings = nextSettings;
    appendAudit(db, {
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: 'Updated security policy configuration',
      target: 'SYSTEM_POLICY',
      outcome: 'success',
      details: `Quorum ${nextSettings.quorumRequired}/${nextSettings.totalTrusteesTarget} · Offline payload cap ${nextSettings.maxOfflinePayloadBytes}B.`,
    });

    return { settings: db.settings };
  },

  async exportWorkspace(token: string | null) {
    const db = loadDb();
    requireSession(db, token);
    return {
      exportedAt: nowUtcLabel(),
      settings: db.settings,
      summary: buildDashboardSummary(db),
      topics: db.topics,
      papers: db.papers.map(({ questionIds: _qids, ...meta }) => meta),
      trustees: db.trustees,
      releases: db.releases,
      centres: db.centres,
      auditLogs: db.auditLogs,
    };
  },
};
