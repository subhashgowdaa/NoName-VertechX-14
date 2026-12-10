export interface SecureUser {
  user_id: string;
  name: string;
  email: string;
  role: 'admin' | 'trustee' | 'centre';
  trustee_id: number | null;
  centre_id: string | null;
}

export interface SecurePaper {
  paper_id: string;
  centre_id: string;
  subject: string;
  release_time: string;
  status: string;
  approval_count: number;
}

export interface GeneratedPaper {
  paper_id: string;
  question_count: number;
  total_marks: number;
  sha256: string;
}

const TOKEN_KEY = 'ghostpaper_secure_session';

export function getSecureToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setSecureToken(token: string | null) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

export async function secureRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown
): Promise<T> {

  const token = getSecureToken();

  const response = await fetch(path, {
    method,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? {
        Authorization: `Bearer ${token}`
      } : {})
    },
    ...(body !== undefined ? {
      body: JSON.stringify(body)
    } : {})
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {

    if (response.status === 401) {
      setSecureToken(null);
      window.dispatchEvent(
        new Event('ghostpaper-session-expired')
      );
    }

    throw new Error(
      data.error || `Request failed (${response.status})`
    );
  }

  return data as T;
}

export const secureApi = {

  async login(email: string, password: string) {

    const result = await secureRequest<{
      success: boolean;
      token: string;
      user: SecureUser;
    }>('/api/auth/login', 'POST', {
      email,
      password
    });

    setSecureToken(result.token);

    return result.user;
  },

  async me() {
    const result = await secureRequest<{
      user: SecureUser;
    }>('/api/auth/me');

    return result.user;
  },

  async logout() {
    try {
      await secureRequest(
        '/api/auth/logout', 'POST'
      );
    } finally {
      setSecureToken(null);
    }
  },

  listPapers() {
    return secureRequest<{
      total: number;
      papers: SecurePaper[];
    }>('/api/papers');
  },

  generatedPapers() {
    return secureRequest<{
      total: number;
      papers: GeneratedPaper[];
    }>('/api/generated-papers');
  },

  createGeneratedPaper(data: {
    generated_paper_id: string;
    centre_id: string;
    subject: string;
    release_time: string;
  }) {
    return secureRequest<{
      success: boolean;
      paper_id: string;
      question_count: number;
    }>('/api/papers/create-generated', 'POST', data);
  },

  approvePaper(paperId: string) {
    return secureRequest<{
      success: boolean;
      trustee_id: number;
      approvals: number;
      threshold_reached: boolean;
    }>('/api/papers/approve', 'POST', {
      paper_id: paperId
    });
  },

  approvalStatus(paperId: string) {
    return secureRequest<{
      approval_count: number;
      required_approvals: number;
      threshold_reached: boolean;
      approvals: Array<{
        trustee_id: number;
        approved_at: string;
      }>;
    }>(
      `/api/papers/${encodeURIComponent(paperId)}/approvals`
    );
  },

  retrievePaper(paperId: string) {
    return secureRequest<{
      success: boolean;
      status: string;
      approval_count: number;
      paper: {
        paper_id: string;
        centre_id: string;
        subject: string;
        questions: string[];
      };
    }>('/api/papers/release', 'POST', {
      paper_id: paperId
    });
  },

  investigate(leakedText: string) {
    return secureRequest<Record<string, unknown>>(
      '/api/investigate',
      'POST',
      { leaked_text: leakedText }
    );
  },

  auditLogs() {
    return secureRequest<{
      logs: Array<{
        log_id: number;
        action: string;
        details: string;
        timestamp: string;
      }>;
    }>('/api/audit-logs');
  }
};
