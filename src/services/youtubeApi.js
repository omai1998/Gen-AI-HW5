const API = process.env.REACT_APP_API_URL || '';

export async function downloadYouTubeChannelData(channelUrl, maxVideos, onProgress) {
  const res = await fetch(`${API}/api/youtube/channel-data`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: channelUrl, maxVideos }),
  });
  if (!res.ok) {
    const text = await res.text();
    let errMsg = text;
    try {
      const j = JSON.parse(text);
      errMsg = j.error || text;
    } catch {}
    throw new Error(errMsg);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalBlob = null;
  let errorMsg = null;

  const processLine = (line) => {
    if (!line.trim()) return;
    try {
      const data = JSON.parse(line);
      if (data.type === 'error') {
        errorMsg = data.error || 'Unknown error';
      } else if (data.type === 'progress' && onProgress) {
        onProgress({
          current: data.current ?? 0,
          total: data.total ?? 0,
          message: data.message ?? '',
        });
      } else if (data.type === 'complete' && data.blob) {
        const binary = atob(data.blob);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        finalBlob = new Blob([bytes], { type: 'application/json' });
      }
    } catch {}
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) processLine(line);
  }
  if (buffer.trim()) processLine(buffer);

  if (errorMsg) throw new Error(errorMsg);
  if (!finalBlob) throw new Error('No data received');
  return finalBlob;
}
