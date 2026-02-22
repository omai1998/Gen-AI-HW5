import { useState } from 'react';
import Chat from './Chat';
import YouTubeChannelDownload from './YouTubeChannelDownload';
import './MainLayout.css';

export default function MainLayout({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('chat');

  return (
    <div className="main-layout">
      <header className="main-header">
        <nav className="main-tabs">
          <button
            type="button"
            className={`main-tab ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            Chat
          </button>
          <button
            type="button"
            className={`main-tab ${activeTab === 'youtube' ? 'active' : ''}`}
            onClick={() => setActiveTab('youtube')}
          >
            YouTube Channel Download
          </button>
        </nav>
        <div className="main-header-user">
          <span className="main-username">{user?.firstName || user?.username || 'User'}</span>
          <button type="button" onClick={onLogout} className="main-logout">
            Log out
          </button>
        </div>
      </header>
      <main className="main-content">
        {activeTab === 'chat' && <Chat user={user} onLogout={onLogout} />}
        {activeTab === 'youtube' && <YouTubeChannelDownload />}
      </main>
    </div>
  );
}
