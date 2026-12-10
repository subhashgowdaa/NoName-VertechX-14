import React, { useCallback, useEffect, useState } from 'react';
import { LeakInvestigationView } from './components/LeakInvestigationView';
import { AdminOverview } from './components/AdminOverview';
import { AuditLogsView } from './components/AuditLogsView';
import { CentresView } from './components/CentresView';
import { LoginView } from './components/LoginView';
import { OfflineSimulatorView } from './components/OfflineSimulatorView';
import { PaperReleaseView } from './components/PaperReleaseView';
import { QuestionPapersView } from './components/QuestionPapersView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { TrusteeApprovalView } from './components/TrusteeApprovalView';
import { DEFAULT_POLICY_SETTINGS } from './domain/ghostPaperLogic';
import { getStoredToken, ghostPaperApi, setStoredToken } from './services/api';
import type {
  AuditLogEntry,
  DashboardSummary,
  NavSection,
  PaperRelease,
  QuestionItem,
  QuestionPaper,
  QuestionTopic,
  SystemPolicySettings,
  TrusteeProfile,
  UserRole,
  UserSession,
} from './types/ghostPaper';

const ROLE_DEFAULT_SECTION: Record<UserRole, NavSection> = {
  admin: 'overview',
  trustee: 'trustees',
  centre: 'centres',
};

export default function App() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() => Boolean(getStoredToken()));
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isOfflineSimulated, setIsOfflineSimulated] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Shared live state
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [topics, setTopics] = useState<QuestionTopic[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [trustees, setTrustees] = useState<TrusteeProfile[]>([]);
  const [releases, setReleases] = useState<PaperRelease[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuditLogEntry[]>([]);
  const [policySettings, setPolicySettings] = useState<SystemPolicySettings>(
    DEFAULT_POLICY_SETTINGS
  );

  const [selectedReleaseId, setSelectedReleaseId] = useState<string>('');
  const [selectedCentreId, setSelectedCentreId] = useState<string>('');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [dash, papersRes, trusteesRes, settingsRes] = await Promise.all([
        ghostPaperApi.getAdminDashboard(),
        ghostPaperApi.getPapers(),
        ghostPaperApi.getTrustees(),
        ghostPaperApi.getSettings(),
      ]);
      setSummary(dash.summary);
      setTopics(dash.topics);
      setReleases(dash.releases);
      setRecentLogs(dash.recentLogs);
      setPapers(papersRes.papers);
      setQuestions(papersRes.questions);
      setTrustees(trusteesRes.trustees);
      setPolicySettings(settingsRes.settings);

      if (dash.releases.length > 0) {
        setSelectedReleaseId((prev) =>
          dash.releases.some((r) => r.id === prev) ? prev : dash.releases[0].id
        );
      } else {
        setSelectedReleaseId('');
      }

      setRefreshTick((n) => n + 1);
    } catch {
      // Preserve in-memory view when network is offline
    }
  }, []);

  // Restore existing Bearer token session on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setRestoringSession(false);
      return;
    }

    ghostPaperApi
      .getCurrentSession()
      .then(async (res) => {
        setSession(res.session);
        setActiveSection(ROLE_DEFAULT_SECTION[res.session.role]);
        if (res.session.assignedCentreId) {
          setSelectedCentreId(res.session.assignedCentreId);
        }
        await loadWorkspaceData();
      })
      .catch(() => {
        setStoredToken(null);
        setSession(null);
      })
      .finally(() => {
        setRestoringSession(false);
      });
  }, [loadWorkspaceData]);

  // Listen to browser connectivity changes
  useEffect(() => {
    const onOnline = () => setIsOfflineSimulated(false);
    const onOffline = () => setIsOfflineSimulated(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleAuthenticated = async (nextSession: UserSession) => {
    setStoredToken(nextSession.token);
    setSession(nextSession);
    setActiveSection(ROLE_DEFAULT_SECTION[nextSession.role]);
    if (nextSession.assignedCentreId) {
      setSelectedCentreId(nextSession.assignedCentreId);
    }
    await loadWorkspaceData();
  };

  const handleSignOut = async () => {
    try {
      await ghostPaperApi.logout();
    } catch {
      // Ignore logout network error
    }
    setStoredToken(null);
    setSession(null);
    setSummary(null);
    setTopics([]);
    setQuestions([]);
    setPapers([]);
    setTrustees([]);
    setReleases([]);
    setRecentLogs([]);
    setSelectedReleaseId('');
    setSelectedCentreId('');
    setMobileMenuOpen(false);
  };

  const handleNavigate = (section: NavSection, contextId?: string) => {
    if (section === 'trustees' && contextId) {
      setSelectedReleaseId(contextId);
    }
    if (section === 'centres' && contextId) {
      setSelectedCentreId(contextId);
    }
    setActiveSection(section);
  };

  const handleToggleWindow = async (releaseId: string, open: boolean) => {
    await ghostPaperApi.toggleReleaseWindow(releaseId, open);
    await loadWorkspaceData();
  };

  if (restoringSession) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] text-slate-700 flex items-center justify-center text-sm">
        Restoring authenticated session...
      </div>
    );
  }

  if (!session) {
    return <LoginView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-slate-900 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => handleNavigate(sec)}
        session={session}
        pendingApprovalsCount={summary?.pendingApprovalsCount ?? 0}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          session={session}
          isOfflineSimulated={isOfflineSimulated}
          onToggleOffline={() => setIsOfflineSimulated((prev) => !prev)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && summary && (
            <AdminOverview
              summary={summary}
              topics={topics}
              releases={releases}
              recentLogs={recentLogs}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'overview' && !summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-28 rounded-xl bg-white border border-slate-200 shadow-xs"
                />
              ))}
            </div>
          )}

          {activeSection === 'papers' && (
            <QuestionPapersView
              papers={papers}
              topics={topics}
              questions={questions}
              totalRegisteredQuestions={summary?.registeredQuestions ?? questions.length}
              onAfterAction={loadWorkspaceData}
            />
          )}

          {activeSection === 'trustees' && (
            <TrusteeApprovalView
              trustees={trustees}
              releases={releases}
              quorumRequired={policySettings.quorumRequired}
              totalTrusteesTarget={policySettings.totalTrusteesTarget}
              selectedReleaseId={selectedReleaseId}
              onSelectRelease={setSelectedReleaseId}
              onAfterAction={loadWorkspaceData}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'centres' && (
            <CentresView
              selectedCentreId={selectedCentreId}
              onSelectCentreId={setSelectedCentreId}
              releases={releases}
              isOfflineSimulated={isOfflineSimulated}
              onAfterAction={loadWorkspaceData}
            />
          )}

          {activeSection === 'releases' && (
            <PaperReleaseView
              releases={releases}
              papers={papers}
              trusteeCount={trustees.length}
              quorumRequired={policySettings.quorumRequired}
              maxOfflinePayloadBytes={policySettings.maxOfflinePayloadBytes}
              onToggleWindow={handleToggleWindow}
              onAfterAction={loadWorkspaceData}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'offline' && (
            <OfflineSimulatorView
              selectedCentreId={selectedCentreId}
              onSelectCentreId={setSelectedCentreId}
              releases={releases}
              maxOfflinePayloadBytes={policySettings.maxOfflinePayloadBytes}
              isOfflineSimulated={isOfflineSimulated}
              onToggleOffline={() => setIsOfflineSimulated((prev) => !prev)}
              onAfterSync={loadWorkspaceData}
            />
          )}

          {activeSection === 'investigation' && session.role === 'admin' && <LeakInvestigationView />}

          {activeSection === 'audit-logs' && <AuditLogsView refreshTrigger={refreshTick} />}

          {activeSection === 'settings' && <SettingsView onSettingsUpdated={loadWorkspaceData} />}
        </main>
      </div>
    </div>
  );
}
