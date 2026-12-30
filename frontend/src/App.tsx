import { HashRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { Shell } from './Shell';
import { Loading } from './ui';

function AppRoutes() {
  const { session, ready, isRecovery, clearRecovery } = useAuth();

  if (!ready) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <Loading label="Checking your session…" />
      </main>
    );
  }

  if (isRecovery) {
    return (
      <AuthPage
        initialMode="reset"
        onPasswordResetDone={() => {
          clearRecovery();
        }}
      />
    );
  }

  return (
    <Routes>
      <Route
        path="/reset-password"
        element={
          <AuthPage
            initialMode="reset"
            onPasswordResetDone={() => {
              clearRecovery();
            }}
          />
        }
      />
      <Route path="/login" element={session ? <Shell /> : <AuthPage initialMode="login" />} />
      <Route path="/register" element={session ? <Shell /> : <AuthPage initialMode="register" />} />
      <Route path="/" element={session ? <Shell /> : <LandingPage />} />
      <Route path="/*" element={session ? <Shell /> : <LandingPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </HashRouter>
  );
}
