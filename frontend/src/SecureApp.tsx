import React, { useEffect, useState } from 'react';
import { SecureLoginView } from './components/SecureLoginView';
import { SecureDashboard } from './components/SecureDashboard';
import {
  secureApi,
  getSecureToken,
  setSecureToken
} from './services/secureApi';
import type { SecureUser } from './services/secureApi';

export default function SecureApp() {

  const [user, setUser] = useState<SecureUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    let active = true;

    function sessionExpired() {
      setSecureToken(null);
      setUser(null);
    }

    window.addEventListener(
      'ghostpaper-session-expired',
      sessionExpired
    );

    async function restoreSession() {

      try {
        if (getSecureToken()) {
          const currentUser = await secureApi.me();

          if (active) {
            setUser(currentUser);
          }
        }
      } catch {
        setSecureToken(null);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;

      window.removeEventListener(
        'ghostpaper-session-expired',
        sessionExpired
      );
    };

  }, []);

  async function signOut() {

    try {
      await secureApi.logout();
    } catch {
      window.alert(
        'Local session cleared. Server logout could not be confirmed.'
      );
    } finally {
      setSecureToken(null);
      setUser(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        Restoring secure session...
      </div>
    );
  }

  if (!user) {
    return (
      <SecureLoginView
        onAuthenticated={setUser}
      />
    );
  }

  return (
    <SecureDashboard
      key={user.user_id}
      user={user}
      onSignOut={signOut}
    />
  );
}
