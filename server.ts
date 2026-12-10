import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  SYSTEM_CONSTRAINTS,
  buildDefaultOfflinePayload,
  createInitialAuditLogs,
  createInitialPapers,
  createInitialReleases,
  evaluatePaperRetrievalEligibility,
  evaluateQuorum,
  generateDeterministicCentres,
  generateQuestionTopics,
} from './src/domain/ghostPaperLogic.ts';
import type {
  AuditLogEntry,
  DashboardSummary,
  ExaminationCentre,
  OfflineSyncQueueItem,
  PaperRelease,
  QuestionPaper,
  UserRole,
  UserSession,
} from './src/types/ghostPaper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerState {
  topics: ReturnType<typeof generateQuestionTopics>;
  papers: QuestionPaper[];
  releases: PaperRelease[];
  centres: ExaminationCentre[];
  auditLogs: AuditLogEntry[];
}

function createFreshState(): ServerState {
  return {
    topics: generateQuestionTopics(),
    papers: createInitialPapers(),
    releases: createInitialReleases(),
    centres: generateDeterministicCentres(SYSTEM_CONSTRAINTS.TOTAL_CENTRES),
    auditLogs: createInitialAuditLogs(),
  };
}

let state: ServerState = createFreshState();

function nowUtcLabel(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const newEntry: AuditLogEntry = {
    id: `LOG-${1009 + state.auditLogs.length}`,
    timestamp: nowUtcLabel(),
    ...entry,
  };
  state.auditLogs.unshift(newEntry);
  return newEntry;
}

function buildDashboardSummary(): DashboardSummary {
  const zoneMap = new Map<
    string,
    { zone: string; total: number; online: number; offline: number; verified: number }
  >();

  let onlineCentres = 0;
  let offlineCentres = 0;
  let verifiedCentres = 0;

  for (const centre of state.centres) {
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
  for (const release of state.releases) {
    const q = evaluateQuorum(release.approvals, release.requiredApprovals);
    if (!q.thresholdReached) {
      pendingApprovalsCount += 1;
    }
  }

  return {
    totalCentres: state.centres.length,
    onlineCentres,
    offlineCentres,
    verifiedCentres,
    registeredQuestions: SYSTEM_CONSTRAINTS.TOTAL_QUESTIONS,
    topicCount: SYSTEM_CONSTRAINTS.TOTAL_TOPICS,
    questionsPerPaper: SYSTEM_CONSTRAINTS.QUESTIONS_PER_PAPER,
    generatedPapers: state.papers.length,
    activeTrustees: SYSTEM_CONSTRAINTS.TOTAL_TRUSTEES,
    quorumRequired: SYSTEM_CONSTRAINTS.QUORUM_REQUIRED,
    pendingApprovalsCount,
    offlineTolerancePercent: SYSTEM_CONSTRAINTS.OFFLINE_TOLERANCE_PERCENT,
    maxOfflinePayloadBytes: SYSTEM_CONSTRAINTS.MAX_OFFLINE_PAYLOAD_BYTES,
    zones: Array.from(zoneMap.values()),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // 1. POST /api/login — Authenticate Admin, Trustee, Centre, or Offline Auditor
  app.post('/api/login', (req, res) => {
    const { identifier, passphrase, role } = req.body as {
      identifier?: string;
      passphrase?: string;
      role?: UserRole;
    };

    if (!identifier || !identifier.trim()) {
      res.status(400).json({ error: 'User ID or email is required.' });
      return;
    }

    if (!passphrase || passphrase.trim().length < 4) {
      res.status(400).json({ error: 'Security passphrase must be at least 4 characters.' });
      return;
    }

    const chosenRole: UserRole = role ?? 'admin';
    const roleMap: Record<UserRole, { name: string; roleLabel: string; assignedTrusteeId?: string; assignedCentreId?: string }> = {
      admin: {
        name: 'Ananya Rao',
        roleLabel: 'System Administrator',
      },
      trustee: {
        name: 'Vikramaditya Sen (TRS-04)',
        roleLabel: 'Release Trustee',
        assignedTrusteeId: 'TRS-04',
      },
      centre: {
        name: 'Centre Controller · CTR-001',
        roleLabel: 'Examination Centre',
        assignedCentreId: 'CTR-001',
      },
      offline_auditor: {
        name: 'Resilience Auditor',
        roleLabel: 'Offline Operations Lead',
        assignedCentreId: 'CTR-001',
      },
    };

    const profile = roleMap[chosenRole];
    const session: UserSession = {
      id: `USR-${chosenRole.toUpperCase()}`,
      name: profile.name,
      role: chosenRole,
      roleLabel: profile.roleLabel,
      email: identifier.trim(),
      assignedTrusteeId: profile.assignedTrusteeId,
      assignedCentreId: profile.assignedCentreId,
      authenticatedAt: nowUtcLabel(),
    };

    appendAudit({
      category: 'system',
      actor: session.name,
      actorRole: session.roleLabel,
      action: 'Authenticated into Ghost Paper portal',
      target: session.id,
      outcome: 'success',
      details: `Session established via ${identifier.trim()}.`,
    });

    res.json({ session });
  });

  // 2. GET /api/admin/dashboard — Ecosystem telemetry & summary
  app.get('/api/admin/dashboard', (_req, res) => {
    res.json({
      summary: buildDashboardSummary(),
      topics: state.topics,
      releases: state.releases,
      recentLogs: state.auditLogs.slice(0, 8),
    });
  });

  // 3. GET /api/papers — List question papers and 10-topic question pool
  app.get('/api/papers', (_req, res) => {
    res.json({
      papers: state.papers,
      topics: state.topics,
      totalRegisteredQuestions: SYSTEM_CONSTRAINTS.TOTAL_QUESTIONS,
    });
  });

  // 4. POST /api/papers/generate — Generate a new 90-question sealed paper from 10 topics
  app.post('/api/papers/generate', (req, res) => {
    const { subject, examCode, scheduledAt } = req.body as {
      subject?: string;
      examCode?: string;
      scheduledAt?: string;
    };

    if (!subject || !subject.trim() || !examCode || !examCode.trim()) {
      res.status(400).json({ error: 'Subject title and examination code are required.' });
      return;
    }

    const nextNum = String(state.papers.length + 1).padStart(3, '0');
    const paperId = `GP-2026-${nextNum}`;
    const releaseId = `EXAM-2026-${nextNum}`;
    const schedule = scheduledAt?.trim() || '2026-12-12 09:00 UTC';

    const newPaper: QuestionPaper = {
      id: paperId,
      releaseId,
      subject: subject.trim(),
      examCode: examCode.trim().toUpperCase(),
      totalQuestions: SYSTEM_CONSTRAINTS.QUESTIONS_PER_PAPER,
      topicCount: SYSTEM_CONSTRAINTS.TOTAL_TOPICS,
      assignedCentresCount: 100,
      scheduledAt: schedule,
      durationMinutes: 180,
      encryptionScheme: 'AES-256-GCM + Shamir 3-of-5 Key Wrap',
      packageHash: `sha256:${Math.random().toString(16).slice(2, 14)}...${nextNum}f`,
      topicDistribution: state.topics.map((t) => ({
        topicId: t.id,
        topicName: t.name,
        count: t.questionsPerPaper,
      })),
    };

    const templateApprovals = state.releases[0].approvals.map((a) => ({
      ...a,
      status: 'pending' as const,
      approvedAt: null,
      signatureFingerprint: null,
      comment: null,
    }));

    const newRelease: PaperRelease = {
      id: releaseId,
      paperId,
      subject: subject.trim(),
      scheduledReleaseTime: schedule,
      windowStartIso: '2026-12-12T08:45:00Z',
      windowEndIso: '2026-12-12T12:00:00Z',
      windowState: 'scheduled',
      requiredApprovals: SYSTEM_CONSTRAINTS.QUORUM_REQUIRED,
      totalTrustees: SYSTEM_CONSTRAINTS.TOTAL_TRUSTEES,
      trustedTimeVerified: false,
      offlinePackageBytes: 184,
      approvals: templateApprovals,
    };

    state.papers.unshift(newPaper);
    state.releases.unshift(newRelease);

    appendAudit({
      category: 'system',
      actor: 'System Administrator',
      actorRole: 'Admin',
      action: `Generated 90-question paper ${paperId}`,
      target: releaseId,
      outcome: 'success',
      details: `Compiled ${SYSTEM_CONSTRAINTS.QUESTIONS_PER_PAPER} questions across ${SYSTEM_CONSTRAINTS.TOTAL_TOPICS} topics for ${subject.trim()}.`,
    });

    res.status(201).json({ paper: newPaper, release: newRelease });
  });

  // 5. GET /api/trustees — Trustee roster and release approvals
  app.get('/api/trustees', (_req, res) => {
    res.json({
      releases: state.releases,
      quorumRequired: SYSTEM_CONSTRAINTS.QUORUM_REQUIRED,
      totalTrustees: SYSTEM_CONSTRAINTS.TOTAL_TRUSTEES,
    });
  });

  // 6. GET /api/releases & GET /api/releases/:id
  app.get('/api/releases', (_req, res) => {
    res.json({ releases: state.releases });
  });

  app.get('/api/releases/:id', (req, res) => {
    const release = state.releases.find((r) => r.id === req.params.id);
    if (!release) {
      res.status(404).json({ error: 'Release record not found.' });
      return;
    }
    res.json({ release, quorum: evaluateQuorum(release.approvals, release.requiredApprovals) });
  });

  // 7. POST /api/releases/:id/approve — Submit cryptographic trustee approval
  app.post('/api/releases/:id/approve', (req, res) => {
    const { trusteeId, decision, comment, authToken } = req.body as {
      trusteeId?: string;
      decision?: 'approved' | 'rejected';
      comment?: string;
      authToken?: string;
    };

    const release = state.releases.find((r) => r.id === req.params.id);
    if (!release) {
      res.status(404).json({ error: 'Release ID not found.' });
      return;
    }

    if (!trusteeId) {
      res.status(400).json({ error: 'Trustee ID is required.' });
      return;
    }

    if (!authToken || authToken.trim().length < 4) {
      res.status(400).json({ error: 'Trustee signing passphrase (min 4 chars) is required.' });
      return;
    }

    const record = release.approvals.find((a) => a.trusteeId === trusteeId);
    if (!record) {
      res.status(404).json({ error: 'Trustee not registered for this release.' });
      return;
    }

    const finalDecision = decision === 'rejected' ? 'rejected' : 'approved';
    record.status = finalDecision;
    record.approvedAt = nowUtcLabel();
    record.signatureFingerprint = `ED25519:${Math.random().toString(16).slice(2, 6).toUpperCase()}...${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
    record.comment = comment?.trim() || (finalDecision === 'approved' ? 'Cryptographic quorum share committed.' : 'Release withheld by trustee.');

    const quorum = evaluateQuorum(release.approvals, release.requiredApprovals);
    if (quorum.thresholdReached && release.trustedTimeVerified && release.windowState === 'scheduled') {
      release.windowState = 'active_window';
    }

    appendAudit({
      category: 'approval',
      actor: `${record.name} (${record.trusteeId})`,
      actorRole: 'Trustee',
      action:
        finalDecision === 'approved'
          ? `Submitted approval (${quorum.approvedCount} / ${quorum.totalTrustees})`
          : `Flagged release rejection`,
      target: release.id,
      outcome: finalDecision === 'approved' ? 'success' : 'blocked',
      details: `${record.signatureFingerprint} · ${quorum.thresholdReached ? 'Quorum threshold reached' : `${quorum.approvedCount}/5 approvals`}.`,
    });

    res.json({ release, quorum });
  });

  // 8. POST /api/releases/:id/toggle-window — Allow demo presenter to open/close trusted-time gate
  app.post('/api/releases/:id/toggle-window', (req, res) => {
    const release = state.releases.find((r) => r.id === req.params.id);
    if (!release) {
      res.status(404).json({ error: 'Release not found.' });
      return;
    }

    const { open } = req.body as { open?: boolean };
    release.trustedTimeVerified = Boolean(open);
    release.windowState = open ? 'active_window' : 'scheduled';

    appendAudit({
      category: 'system',
      actor: 'Trusted-Time Oracle',
      actorRole: 'Security Gate',
      action: open ? 'Opened trusted-time release window' : 'Closed trusted-time release window',
      target: release.id,
      outcome: 'success',
      details: `Release ${release.id} window state set to ${release.windowState}.`,
    });

    res.json({ release });
  });

  // 9. GET /api/centres — Filterable/paginated 500-centre directory
  app.get('/api/centres', (req, res) => {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const network = String(req.query.network ?? 'all');
    const auth = String(req.query.auth ?? 'all');
    const zone = String(req.query.zone ?? 'all');
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize ?? 12)));

    const filtered = state.centres.filter((c) => {
      if (network !== 'all' && c.networkStatus !== network) return false;
      if (auth !== 'all' && c.authStatus !== auth) return false;
      if (zone !== 'all' && c.zone !== zone) return false;
      if (search) {
        const hay = `${c.id} ${c.name} ${c.city} ${c.assignedPaperId}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    res.json({
      centres: filtered.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
      counts: {
        all: state.centres.length,
        online: state.centres.filter((c) => c.networkStatus === 'online').length,
        offline: state.centres.filter((c) => c.networkStatus === 'offline').length,
        verified: state.centres.filter((c) => c.authStatus === 'verified').length,
        unverified: state.centres.filter((c) => c.authStatus === 'unverified').length,
      },
    });
  });

  // 10. GET /api/centres/:id — Individual centre details + release status
  app.get('/api/centres/:id', (req, res) => {
    const centre = state.centres.find((c) => c.id.toUpperCase() === req.params.id.toUpperCase());
    if (!centre) {
      res.status(404).json({ error: 'Examination centre not found.' });
      return;
    }

    const release = state.releases.find((r) => r.id === centre.assignedReleaseId) ?? state.releases[0];
    const quorum = evaluateQuorum(release.approvals, release.requiredApprovals);
    const offlinePayload = buildDefaultOfflinePayload(centre.id, release.id, release.paperId, 'standard');

    res.json({ centre, release, quorum, offlinePayload });
  });

  // 11. POST /api/centres/verify — Verify examination centre credentials
  app.post('/api/centres/verify', (req, res) => {
    const { centreId, credentialCode } = req.body as {
      centreId?: string;
      credentialCode?: string;
    };

    if (!centreId) {
      res.status(400).json({ error: 'Centre ID is required.' });
      return;
    }

    const centre = state.centres.find((c) => c.id.toUpperCase() === centreId.toUpperCase());
    if (!centre) {
      res.status(404).json({ error: 'Centre ID not found in 500-centre registry.' });
      return;
    }

    if (credentialCode !== undefined && credentialCode.trim().length < 4) {
      res.status(400).json({ error: 'Credential verification code must be at least 4 characters.' });
      return;
    }

    centre.authStatus = 'verified';
    centre.lastSyncAt = nowUtcLabel();

    appendAudit({
      category: 'centre_auth',
      actor: centre.id,
      actorRole: 'Examination Centre',
      action: 'Centre credentials verified',
      target: centre.id,
      outcome: 'success',
      details: `Hardware attestation ${centre.credentialFingerprint} validated for ${centre.zone}.`,
    });

    res.json({ centre });
  });

  // Toggle centre online/offline network status in simulation
  app.post('/api/centres/:id/network', (req, res) => {
    const centre = state.centres.find((c) => c.id.toUpperCase() === req.params.id.toUpperCase());
    if (!centre) {
      res.status(404).json({ error: 'Centre not found.' });
      return;
    }
    const { networkStatus } = req.body as { networkStatus?: 'online' | 'offline' };
    centre.networkStatus = networkStatus === 'offline' ? 'offline' : 'online';
    if (centre.networkStatus === 'online') {
      centre.lastSyncAt = nowUtcLabel();
    }

    appendAudit({
      category: 'offline_sync',
      actor: centre.id,
      actorRole: 'Network Telemetry',
      action: `Centre switched to ${centre.networkStatus.toUpperCase()} mode`,
      target: centre.id,
      outcome: 'success',
      details:
        centre.networkStatus === 'offline'
          ? 'Link dropped; relying on cached <=200B offline authorization metadata.'
          : 'Connectivity restored; ready for live server verification.',
    });

    res.json({ centre });
  });

  // 12. POST /api/papers/retrieve — Server-authoritative retrieval gate
  app.post('/api/papers/retrieve', (req, res) => {
    const { centreId, releaseId, clientOnline } = req.body as {
      centreId?: string;
      releaseId?: string;
      clientOnline?: boolean;
    };

    if (!centreId) {
      res.status(400).json({ error: 'Centre ID is required.' });
      return;
    }

    const centre = state.centres.find((c) => c.id.toUpperCase() === centreId.toUpperCase());
    if (!centre) {
      res.status(404).json({ error: 'Examination centre not found.' });
      return;
    }

    const release =
      state.releases.find((r) => r.id === (releaseId ?? centre.assignedReleaseId)) ??
      state.releases[0];
    const paper = state.papers.find((p) => p.id === release.paperId) ?? state.papers[0];

    const evaluation = evaluatePaperRetrievalEligibility({
      centre,
      release,
      isOnline: clientOnline !== false,
    });

    if (!evaluation.authorized) {
      centre.retrievalStatus = 'blocked';
      appendAudit({
        category: 'security_block',
        actor: centre.id,
        actorRole: 'Examination Centre',
        action: `Blocked retrieval for ${paper.id}`,
        target: release.id,
        outcome: 'blocked',
        details: evaluation.reason,
      });

      res.status(403).json({
        evaluation,
        centre,
        release,
      });
      return;
    }

    centre.retrievalStatus = 'authorized';
    centre.lastSyncAt = nowUtcLabel();

    appendAudit({
      category: 'retrieval',
      actor: centre.id,
      actorRole: 'Examination Centre',
      action: `Authorized retrieval of sealed paper ${paper.id}`,
      target: release.id,
      outcome: 'success',
      details: `Delivered ${paper.totalQuestions}-question sealed manifest (${paper.encryptionScheme}).`,
    });

    res.json({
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
      },
    });
  });

  // 13. POST /api/offline/package — Build & verify <=200B offline authorization metadata
  app.post('/api/offline/package', (req, res) => {
    const { centreId, preset } = req.body as {
      centreId?: string;
      preset?: 'standard' | 'compact' | 'oversized';
    };

    const centre =
      state.centres.find((c) => c.id.toUpperCase() === (centreId ?? 'CTR-001').toUpperCase()) ??
      state.centres[0];
    const release =
      state.releases.find((r) => r.id === centre.assignedReleaseId) ?? state.releases[0];

    const payloadEvaluation = buildDefaultOfflinePayload(
      centre.id,
      release.id,
      release.paperId,
      preset ?? 'standard'
    );

    if (!payloadEvaluation.withinBudget) {
      appendAudit({
        category: 'security_block',
        actor: 'Payload Size Enforcer',
        actorRole: 'Offline Gateway',
        action: `Rejected oversized offline package (${payloadEvaluation.totalBytes} B > 200 B)`,
        target: centre.id,
        outcome: 'blocked',
        details: 'Payload exceeded strict 200-byte transmission cap.',
      });
      res.status(422).json({ payloadEvaluation, error: 'Offline payload exceeds 200-byte limit.' });
      return;
    }

    res.json({ payloadEvaluation, centre, release });
  });

  // 14. POST /api/offline/sync — Flush queued offline records when connectivity returns
  app.post('/api/offline/sync', (req, res) => {
    const { centreId, queuedItems } = req.body as {
      centreId?: string;
      queuedItems?: OfflineSyncQueueItem[];
    };

    const centre =
      state.centres.find((c) => c.id.toUpperCase() === (centreId ?? 'CTR-001').toUpperCase()) ??
      state.centres[0];

    const count = Array.isArray(queuedItems) ? queuedItems.length : 0;
    centre.networkStatus = 'online';
    centre.lastSyncAt = nowUtcLabel();

    appendAudit({
      category: 'offline_sync',
      actor: centre.id,
      actorRole: 'Offline Sync Engine',
      action: `Synchronized ${count} queued offline record${count === 1 ? '' : 's'}`,
      target: centre.id,
      outcome: 'success',
      details:
        count > 0
          ? `Reconciled queued telemetry: ${queuedItems!.map((q) => q.eventType).join(', ')}.`
          : 'Verified metadata parity after reconnection.',
    });

    res.json({
      syncedAt: centre.lastSyncAt,
      syncedCount: count,
      centre,
    });
  });

  // 15. GET /api/audit-logs
  app.get('/api/audit-logs', (req, res) => {
    const category = String(req.query.category ?? 'all');
    const search = String(req.query.search ?? '').trim().toLowerCase();

    const logs = state.auditLogs.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (search) {
        const hay = `${entry.actor} ${entry.action} ${entry.target} ${entry.details}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ logs, total: logs.length });
  });

  // 16. POST /api/demo/reset
  app.post('/api/demo/reset', (_req, res) => {
    state = createFreshState();
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ghost Paper server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Ghost Paper server:', err);
  process.exit(1);
});
