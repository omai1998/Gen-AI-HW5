import { useState } from 'react';
import { downloadYouTubeChannelData } from '../services/youtubeApi';
import './YouTubeChannelDownload.css';

export default function YouTubeChannelDownload() {
  const [url, setUrl] = useState('');
  const [maxVideos, setMaxVideos] = useState(10);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, message: '' });
  const [error, setError] = useState('');
  const [downloadUrl, setDownloadUrl] = useState(null);

  const handleDownload = async () => {
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Please enter a YouTube channel URL');
      return;
    }
    const max = Math.min(100, Math.max(1, Number(maxVideos) || 10));
    setError('');
    setLoading(true);
    setProgress({ current: 0, total: max, message: 'Starting...' });
    setDownloadUrl(null);

    try {
      const blob = await downloadYouTubeChannelData(trimmed, max, (p) => setProgress(p));
      const blobUrl = URL.createObjectURL(blob);
      setDownloadUrl(blobUrl);
      setProgress((prev) => ({ ...prev, message: 'Complete! Click Download JSON below.' }));
    } catch (err) {
      setError(err.message || 'Failed to download channel data');
      setProgress({ current: 0, total: 0, message: '' });
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadJson = () => {
    if (!downloadUrl) return;
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `youtube-channel-data-${Date.now()}.json`;
    a.click();
  };

  return (
    <div className="youtube-download">
      <div className="youtube-download-card">
        <h2 className="youtube-title">YouTube Channel Data Download</h2>
        <p className="youtube-desc">
          Enter a YouTube channel URL to download metadata for its videos, including title,
          description, transcript (if available), duration, views, likes, comments, and more.
        </p>
        <div className="youtube-form">
          <label htmlFor="channel-url">Channel URL</label>
          <input
            id="channel-url"
            type="url"
            placeholder="https://www.youtube.com/@veritasium"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
          />
          <div className="youtube-row">
            <label htmlFor="max-videos">Max videos (1–100)</label>
            <input
              id="max-videos"
              type="number"
              min={1}
              max={100}
              value={maxVideos}
              onChange={(e) => setMaxVideos(e.target.value)}
              disabled={loading}
            />
          </div>
          {error && <p className="youtube-error">{error}</p>}
          {loading && (
            <div className="youtube-progress-wrap">
              <div className="youtube-progress-bar">
                <div
                  className="youtube-progress-fill"
                  style={{
                    width: progress.total ? `${(progress.current / progress.total) * 100}%` : '0%',
                  }}
                />
              </div>
              <p className="youtube-progress-text">
                {progress.current} / {progress.total} — {progress.message}
              </p>
            </div>
          )}
          <button
            type="button"
            className="youtube-download-btn"
            onClick={handleDownload}
            disabled={loading}
          >
            {loading ? 'Downloading...' : 'Download Channel Data'}
          </button>
          {downloadUrl && !loading && (
            <button type="button" className="youtube-download-json-btn" onClick={handleDownloadJson}>
              Download JSON file
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
