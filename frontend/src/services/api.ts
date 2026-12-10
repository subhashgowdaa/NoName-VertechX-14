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
  TrusteeProfile,
  UserRole,
  UserSession,
} from '../types/ghostPaper';
import { localFrontendStore } from './localFrontendStore';

const TOKEN_STORAGE_KEY = 'ghost_paper_auth_token';

/**
 * Set VITE_API_BASE_URL in `.env` once Member 1 deploys the backend REST API / Firebase bridge.
 * When unset, the frontend runs standalone using browser localStorage + Web Crypto.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
export const IS_REMOTE_API_ENABLED = Boolean(API_BASE_URL);

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function buildApiUrl(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const response = await fetch(buildApiUrl(path), {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMessage =
      (data as { error?: string; evaluation?: RetrievalEvaluationResult }).error ??
      (data as { evaluation?: RetrievalEvaluationResult }).evaluation?.reason ??
      `Request failed (${response.status})`;
    const error = new Error(errorMessage) as Error & {
      status?: number;
      payload?: unknown;
    };
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data as T;
}

export const ghostPaperApi = {
  getAuthStatus() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getAuthStatus();
    }
    return requestJson<{ hasRegisteredUsers: boolean; userCount: number }>('/api/auth/status');
  },

  getCurrentSession() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getCurrentSession(getStoredToken());
    }
    return requestJson<{ session: UserSession }>('/api/auth/me');
  },

  register(params: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    centreId?: string;
    trusteeTitle?: string;
  }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.register(params);
    }
    return requestJson<{ session: UserSession }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  login(params: { email: string; password: string }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.login(params);
    }
    return requestJson<{ session: UserSession }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  logout() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.logout(getStoredToken());
    }
    return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  getAdminDashboard() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getAdminDashboard(getStoredToken());
    }
    return requestJson<{
      summary: DashboardSummary;
      topics: QuestionTopic[];
      releases: PaperRelease[];
      recentLogs: AuditLogEntry[];
    }>('/api/admin/dashboard');
  },

  getPapers() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getPapers(getStoredToken());
    }
    return requestJson<{
      papers: QuestionPaper[];
      topics: QuestionTopic[];
      questions: QuestionItem[];
      totalRegisteredQuestions: number;
    }>('/api/papers');
  },

  createTopic(params: { code?: string; name: string; description?: string }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.createTopic(getStoredToken(), params);
    }
    return requestJson<{ topic: QuestionTopic }>('/api/topics', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  addQuestions(params: {
    topicId: string;
    prompt?: string;
    difficulty?: 'foundational' | 'applied' | 'analytical';
    bulkPrompts?: string[];
  }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.addQuestions(getStoredToken(), params);
    }
    return requestJson<{ added: number; totalQuestions: number }>('/api/questions', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  generatePaper(params: {
    subject: string;
    examCode: string;
    questionCount?: number;
    durationMinutes?: number;
  }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.generatePaper(getStoredToken(), params);
    }
    return requestJson<{ paper: QuestionPaper }>('/api/papers/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  getTrustees() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getTrustees(getStoredToken());
    }
    return requestJson<{
      trustees: TrusteeProfile[];
      releases: PaperRelease[];
      quorumRequired: number;
      totalTrusteesTarget: number;
    }>('/api/trustees');
  },

  registerTrustee(params: { name: string; email: string; title?: string }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.registerTrustee(getStoredToken(), params);
    }
    return requestJson<{ trustee: TrusteeProfile }>('/api/trustees', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  createRelease(params: {
    paperId: string;
    scheduledReleaseTime?: string;
    openWindowImmediately?: boolean;
  }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.createRelease(getStoredToken(), params);
    }
    return requestJson<{ release: PaperRelease }>('/api/releases', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  approveRelease(
    releaseId: string,
    params: {
      trusteeId: string;
      decision: 'approved' | 'rejected';
      comment?: string;
      signingSecret: string;
    }
  ) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.approveRelease(getStoredToken(), releaseId, params);
    }
    return requestJson<{
      release: PaperRelease;
      quorum: {
        approvedCount: number;
        pendingCount: number;
        rejectedCount: number;
        totalTrustees: number;
        thresholdReached: boolean;
      };
    }>(`/api/releases/${encodeURIComponent(releaseId)}/approve`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  toggleReleaseWindow(releaseId: string, open: boolean) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.toggleReleaseWindow(getStoredToken(), releaseId, open);
    }
    return requestJson<{ release: PaperRelease }>(
      `/api/releases/${encodeURIComponent(releaseId)}/toggle-window`,
      {
        method: 'POST',
        body: JSON.stringify({ open }),
      }
    );
  },

  getCentres(params: {
    search?: string;
    network?: string;
    auth?: string;
    zone?: string;
    page?: number;
    pageSize?: number;
  }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getCentres(getStoredToken(), params);
    }
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.network && params.network !== 'all') query.set('network', params.network);
    if (params.auth && params.auth !== 'all') query.set('auth', params.auth);
    if (params.zone && params.zone !== 'all') query.set('zone', params.zone);
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    return requestJson<{
      centres: ExaminationCentre[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      counts: {
        all: number;
        online: number;
        offline: number;
        verified: number;
        unverified: number;
      };
    }>(`/api/centres?${query.toString()}`);
  },

  createCentre(params: {
    id?: string;
    name: string;
    city: string;
    zone: string;
    assignedReleaseId?: string;
  }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.createCentre(getStoredToken(), params);
    }
    return requestJson<{ centre: ExaminationCentre }>('/api/centres', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  getCentre(id: string) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getCentre(getStoredToken(), id);
    }
    return requestJson<{
      centre: ExaminationCentre;
      release: PaperRelease | null;
      quorum: {
        approvedCount: number;
        thresholdReached: boolean;
      } | null;
    }>(`/api/centres/${encodeURIComponent(id)}`);
  },

  assignReleaseToCentre(centreId: string, releaseId: string) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.assignReleaseToCentre(getStoredToken(), centreId, releaseId);
    }
    return requestJson<{ centre: ExaminationCentre }>(
      `/api/centres/${encodeURIComponent(centreId)}/assign`,
      {
        method: 'POST',
        body: JSON.stringify({ releaseId }),
      }
    );
  },

  verifyCentre(params: { centreId: string; credentialCode: string }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.verifyCentre(getStoredToken(), params);
    }
    return requestJson<{ centre: ExaminationCentre }>('/api/centres/verify', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  setCentreNetwork(centreId: string, networkStatus: 'online' | 'offline') {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.setCentreNetwork(getStoredToken(), centreId, networkStatus);
    }
    return requestJson<{ centre: ExaminationCentre }>(
      `/api/centres/${encodeURIComponent(centreId)}/network`,
      {
        method: 'POST',
        body: JSON.stringify({ networkStatus }),
      }
    );
  },

  async retrievePaper(params: {
    centreId: string;
    releaseId?: string;
    clientOnline: boolean;
  }): Promise<{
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
      questions: Array<{
        number: number;
        id: string;
        prompt: string;
        difficulty: string;
      }>;
    };
  }> {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.retrievePaper(getStoredToken(), params);
    }
    const token = getStoredToken();
    const response = await fetch(buildApiUrl('/api/papers/retrieve'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(params),
    });
    const data = await response.json().catch(() => ({}));
    return {
      authorized: response.ok && data.evaluation?.authorized === true,
      ...data,
    };
  },

  async generateOfflinePackage(params: {
    centreId: string;
    releaseId?: string;
    extraField?: string;
  }): Promise<{
    payloadEvaluation: OfflinePayloadEvaluation;
    centre?: ExaminationCentre;
    release?: PaperRelease;
    withinBudget: boolean;
    error?: string;
  }> {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.generateOfflinePackage(getStoredToken(), params);
    }
    const token = getStoredToken();
    const response = await fetch(buildApiUrl('/api/offline/package'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(params),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && !data.payloadEvaluation) {
      throw new Error(data.error || 'Failed to generate offline package.');
    }
    return {
      payloadEvaluation: data.payloadEvaluation,
      centre: data.centre,
      release: data.release,
      withinBudget: response.ok,
      error: data.error,
    };
  },

  syncOfflineQueue(params: { centreId: string; queuedItems: OfflineSyncQueueItem[] }) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.syncOfflineQueue(getStoredToken(), params);
    }
    return requestJson<{
      syncedAt: string;
      syncedCount: number;
      centre: ExaminationCentre;
    }>('/api/offline/sync', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async getAuditLogs(params: {
    category?: AuditCategory | 'all';
    search?: string;
  }): Promise<{ logs: AuditLogEntry[]; total: number }> {

    const response = await fetch('/api/audit-logs');

    if (!response.ok) {
      throw new Error('Backend audit logs unavailable');
    }

    const data = await response.json();

    const logs: AuditLogEntry[] = data.logs.map((row: {
      log_id: number;
      action: string;
      details: string;
      timestamp: string;
    }): AuditLogEntry => {

      const blocked =
        row.action.includes('DENIED') ||
        row.action.includes('BLOCKED') ||
        row.action === 'INSUFFICIENT_TRUSTEES';

      return {
        id: String(row.log_id),
        timestamp: row.timestamp,
        category: blocked
          ? 'security_block'
          : row.action === 'PAPER_RELEASED'
            ? 'retrieval'
            : 'system',
        actor: 'Not recorded',
        actorRole: 'Backend event',
        action: row.action,
        target: row.details.startsWith('GP-')
          ? row.details
          : '-',
        outcome: blocked ? 'blocked' : 'success',
        details: row.details,
      };
    });

    const search = (params.search ?? '').toLowerCase();

    const filtered = logs.filter(log => {
      const categoryMatches =
        !params.category ||
        params.category === 'all' ||
        log.category === params.category;

      const searchMatches = [
        log.action,
        log.target,
        log.details,
        log.actor,
      ].join(' ').toLowerCase().includes(search);

      return categoryMatches && searchMatches;
    });

    return {
      logs: filtered,
      total: filtered.length,
    };
  },

  getSettings() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.getSettings(getStoredToken());
    }
    return requestJson<{ settings: SystemPolicySettings }>('/api/settings');
  },

  updateSettings(settings: SystemPolicySettings) {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.updateSettings(getStoredToken(), settings);
    }
    return requestJson<{ settings: SystemPolicySettings }>('/api/settings', {
      method: 'POST',
      body: JSON.stringify(settings),
    });
  },

  exportWorkspace() {
    if (!IS_REMOTE_API_ENABLED) {
      return localFrontendStore.exportWorkspace(getStoredToken());
    }
    return requestJson<Record<string, unknown>>('/api/export');
  },
};
