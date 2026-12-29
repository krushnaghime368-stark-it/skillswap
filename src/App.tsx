import { useState } from 'react';
import { HashRouter } from 'react-router-dom';
import { AuthProvider } from './auth';
import { LocalLogin } from './LocalLogin';
import { Shell } from './Shell';

export default function App() {
  const [signedIn, setSignedIn] = useState(
    () => localStorage.getItem('skillswap_local_auth') === 'true' || sessionStorage.getItem('skillswap_local_auth') === 'true'
  );
  if (!signedIn) return <LocalLogin onSuccess={() => setSignedIn(true)} />;
  return <HashRouter><AuthProvider><Shell /></AuthProvider></HashRouter>;
}
