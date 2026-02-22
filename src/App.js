import { useState } from 'react';
import Auth from './components/Auth';
import MainLayout from './components/MainLayout';
import './App.css';

function App() {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('chatapp_user');
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      // Support legacy format: stored as plain username string
      if (typeof parsed === 'string') {
        return { username: parsed, firstName: null, lastName: null };
      }
      return parsed?.username ? parsed : null;
    } catch {
      return null;
    }
  });

  const handleLogin = (userData) => {
    const toStore = {
      username: userData.username,
      firstName: userData.firstName || null,
      lastName: userData.lastName || null,
    };
    localStorage.setItem('chatapp_user', JSON.stringify(toStore));
    setUser(toStore);
  };

  const handleLogout = () => {
    localStorage.removeItem('chatapp_user');
    setUser(null);
  };

  if (user) {
    return <MainLayout user={user} onLogout={handleLogout} />;
  }
  return <Auth onLogin={handleLogin} />;
}

export default App;
