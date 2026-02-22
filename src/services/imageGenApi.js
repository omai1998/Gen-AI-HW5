// Use proxy (package.json) when empty; set REACT_APP_API_URL=http://localhost:3001 if proxy fails
const API = process.env.REACT_APP_API_URL || '';

export async function generateImage(prompt, referenceImageBase64 = null, referenceImageMimeType = null) {
  const url = `${API}/api/generate-image`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      referenceImageBase64: referenceImageBase64 || undefined,
      referenceImageMimeType: referenceImageMimeType || undefined,
    }),
  });
  const text = await res.text();
  if (text.trimStart().startsWith('<')) {
    throw new Error(
      'API returned HTML instead of JSON. Is the backend running? Start with "npm start" and ensure the server on port 3001 is up. Add REACT_APP_API_URL=http://localhost:3001 to .env if needed.'
    );
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Invalid API response. Is the backend running on port 3001?');
  }
  if (!res.ok) throw new Error(data.error || 'Image generation failed');
  return data;
}
