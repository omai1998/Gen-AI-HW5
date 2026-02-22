import './PlayVideoCard.css';

export default function PlayVideoCard({ videoUrl, title, thumbnailUrl }) {
  if (!videoUrl) return null;

  return (
    <a
      href={videoUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="play-video-card"
    >
      <div className="play-video-thumb-wrap">
        {thumbnailUrl ? (
          <img src={thumbnailUrl} alt="" className="play-video-thumb" />
        ) : (
          <div className="play-video-thumb-placeholder">▶</div>
        )}
        <span className="play-video-overlay-icon" aria-hidden>▶</span>
      </div>
      <div className="play-video-info">
        <span className="play-video-title">{title}</span>
        <span className="play-video-hint">Click to open on YouTube</span>
      </div>
    </a>
  );
}
