require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { YoutubeTranscript } = require('youtube-transcript');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI;
const DB = 'chatapp';

let db;

async function connect() {
  const client = await MongoClient.connect(URI);
  db = client.db(DB);
  return db;
}

const requireDb = (req, res, next) => {
  if (!db) return res.status(503).json({ error: 'Database not connected. Auth and sessions unavailable.' });
  next();
};

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3000" style="color:#ffd700">localhost:3000</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', async (req, res) => {
  if (!db) return res.json({ usersCount: 0, sessionsCount: 0, dbConnected: false });
  try {
    const usersCount = await db.collection('users').countDocuments();
    const sessionsCount = await db.collection('sessions').countDocuments();
    res.json({ usersCount, sessionsCount, dbConnected: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users (require DB) ────────────────────────────────────────────────────────

app.use('/api/users', requireDb);
app.use('/api/sessions', requireDb);
app.use('/api/messages', requireDb);

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, email, firstName, lastName } = req.body;
    console.log('[POST /api/users] received:', { username, email, firstName, lastName });
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    const doc = {
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: firstName ? String(firstName).trim() : null,
      lastName: lastName ? String(lastName).trim() : null,
      createdAt: new Date().toISOString(),
    };
    await db.collection('users').insertOne(doc);
    console.log('[POST /api/users] inserted user:', name, 'firstName:', doc.firstName, 'lastName:', doc.lastName);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || null,
      lastName: user.lastName || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await db
      .collection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: s._id.toString(),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await db.collection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: result.insertedId.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await db.collection('sessions').deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', async (req, res) => {
  try {
    const { title } = req.body;
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await db
      .collection('sessions')
      .findOne({ _id: new ObjectId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube Channel Data ─────────────────────────────────────────────────────

const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY || process.env.REACT_APP_YOUTUBE_API_KEY;

function parseChannelUrl(url) {
  const str = String(url).trim();
  const handleMatch = str.match(/youtube\.com\/@([\w-]+)/i) || str.match(/youtu\.be\/@([\w-]+)/i);
  if (handleMatch) return { type: 'handle', value: handleMatch[1] };
  const channelMatch = str.match(/youtube\.com\/channel\/(UC[\w-]{22})/i);
  if (channelMatch) return { type: 'channelId', value: channelMatch[1] };
  const customMatch = str.match(/youtube\.com\/c\/([\w-]+)/i);
  if (customMatch) return { type: 'custom', value: customMatch[1] };
  return null;
}

async function resolveChannelId(parsed, apiKey) {
  if (parsed.type === 'channelId') return parsed.value;
  const base = 'https://www.googleapis.com/youtube/v3';
  if (parsed.type === 'handle') {
    const handle = parsed.value.startsWith('@') ? parsed.value : `@${parsed.value}`;
    const res = await fetch(
      `${base}/channels?part=id&forHandle=${encodeURIComponent(handle)}&key=${apiKey}`
    );
    const data = await res.json();
    if (data.items?.[0]?.id) return data.items[0].id;
  }
  if (parsed.type === 'custom') {
    const res = await fetch(
      `${base}/search?part=snippet&type=channel&q=${encodeURIComponent(parsed.value)}&key=${apiKey}`
    );
    const data = await res.json();
    const ch = data.items?.[0]?.snippet?.channelId;
    if (ch) return ch;
  }
  return null;
}

async function getUploadsPlaylistId(channelId, apiKey) {
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
  );
  const data = await res.json();
  return data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads || null;
}

async function getVideoIds(playlistId, maxResults, apiKey) {
  const ids = [];
  let pageToken = '';
  while (ids.length < maxResults) {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${playlistId}&maxResults=${Math.min(50, maxResults - ids.length)}&pageToken=${pageToken}&key=${apiKey}`
    );
    const data = await res.json();
    for (const item of data.items || []) {
      if (item.contentDetails?.videoId) ids.push(item.contentDetails.videoId);
      if (ids.length >= maxResults) break;
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return ids;
}

async function getVideoDetails(videoIds, apiKey) {
  if (videoIds.length === 0) return [];
  const ids = videoIds.join(',');
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${ids}&key=${apiKey}`
  );
  const data = await res.json();
  return data.items || [];
}

function formatDuration(iso) {
  if (!iso) return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return iso;
  const h = parseInt(match[1] || 0, 10);
  const m = parseInt(match[2] || 0, 10);
  const s = parseInt(match[3] || 0, 10);
  const parts = [];
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

function sendProgress(res, current, total, message) {
  res.write(JSON.stringify({ type: 'progress', current, total, message }) + '\n');
}

app.post('/api/youtube/channel-data', async (req, res) => {
  if (!YOUTUBE_API_KEY) {
    return res.status(500).json({ error: 'YouTube API key not configured. Add YOUTUBE_API_KEY to .env' });
  }
  try {
    const { url, maxVideos } = req.body;
    const max = Math.min(100, Math.max(1, Number(maxVideos) || 10));
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Channel URL required' });
    }
    res.setHeader('Content-Type', 'application/x-ndjson');
    const parsed = parseChannelUrl(url);
    if (!parsed) {
      res.write(JSON.stringify({ type: 'error', error: 'Invalid YouTube channel URL' }) + '\n');
      return res.end();
    }
    sendProgress(res, 0, Math.max(1, max), 'Resolving channel...');
    const channelId = await resolveChannelId(parsed, YOUTUBE_API_KEY);
    if (!channelId) {
      res.write(JSON.stringify({ type: 'error', error: 'Could not find channel' }) + '\n');
      return res.end();
    }
    sendProgress(res, 0, Math.max(1, max), 'Fetching video list...');
    const playlistId = await getUploadsPlaylistId(channelId, YOUTUBE_API_KEY);
    if (!playlistId) {
      res.write(JSON.stringify({ type: 'error', error: 'Could not get uploads playlist' }) + '\n');
      return res.end();
    }
    const videoIds = await getVideoIds(playlistId, max, YOUTUBE_API_KEY);
    const details = await getVideoDetails(videoIds, YOUTUBE_API_KEY);
    const total = details.length;
    const results = [];
    for (let i = 0; i < total; i++) {
      const v = details[i];
      const vid = v.id;
      const snip = v.snippet || {};
      const stat = v.statistics || {};
      sendProgress(res, i + 1, Math.max(total, max), `Fetching: ${snip.title?.slice(0, 40)}...`);
      let transcript = null;
      try {
        const chunks = await YoutubeTranscript.fetchTranscript(vid);
        transcript = (chunks || []).map((c) => c.text).join(' ');
      } catch {
        transcript = null;
      }
      results.push({
        videoId: vid,
        videoUrl: `https://www.youtube.com/watch?v=${vid}`,
        title: snip.title || null,
        description: snip.description || null,
        transcript: transcript || null,
        duration: formatDuration(v.contentDetails?.duration) || null,
        durationRaw: v.contentDetails?.duration || null,
        releaseDate: snip.publishedAt || null,
        viewCount: stat.viewCount ? parseInt(stat.viewCount, 10) : null,
        likeCount: stat.likeCount ? parseInt(stat.likeCount, 10) : null,
        commentCount: stat.commentCount ? parseInt(stat.commentCount, 10) : null,
      });
    }
    const json = JSON.stringify({ channelId, videos: results }, null, 2);
    const blob = Buffer.from(json, 'utf8').toString('base64');
    res.write(JSON.stringify({ type: 'complete', blob }) + '\n');
    res.end();
  } catch (err) {
    console.error('[YouTube]', err);
    res.write(JSON.stringify({ type: 'error', error: err.message }) + '\n');
    res.end();
  }
});

// ── Image generation (Gemini Imagen) ───────────────────────────────────────────

const GEMINI_API_KEY = process.env.REACT_APP_GEMINI_API_KEY;

app.post('/api/generate-image', async (req, res) => {
  if (!GEMINI_API_KEY) {
    return res.status(500).json({ error: 'REACT_APP_GEMINI_API_KEY not configured in .env' });
  }
  try {
    const { prompt, referenceImageBase64, referenceImageMimeType } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt required' });
    }
    let finalPrompt = prompt.trim();
    if (referenceImageBase64 && referenceImageMimeType) {
      const { GoogleGenerativeAI } = require('@google/generative-ai');
      const gemini = new GoogleGenerativeAI(GEMINI_API_KEY);
      const model = gemini.getGenerativeModel({
        model: process.env.REACT_APP_GEMINI_MODEL || 'gemini-1.5-flash',
      });
      const visionRes = await model.generateContent([
        {
          inlineData: { mimeType: referenceImageMimeType, data: referenceImageBase64 },
        },
        'Describe this image in 2-3 sentences: its style, colors, composition, and key elements. Focus on what would help recreate a similar look in a new image.',
      ]);
      const desc = visionRes.response?.text?.() || '';
      if (desc) finalPrompt = `${finalPrompt}\n\nStyle/reference (from user's anchor image): ${desc}`;
    }
    const imagenRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt: finalPrompt }],
          parameters: { sampleCount: 1 },
        }),
      }
    );
    const data = await imagenRes.json();
    if (data.error) {
      return res.status(imagenRes.status || 500).json({
        error: data.error.message || 'Imagen error',
      });
    }
    let b64 = null;
    if (data.generatedImages?.[0]?.image?.imageBytes) {
      b64 = data.generatedImages[0].image.imageBytes;
    } else if (data.generated_images?.[0]?.image?.image_bytes) {
      b64 = data.generated_images[0].image.image_bytes;
    } else if (data.predictions?.[0]?.bytesBase64Encoded) {
      b64 = data.predictions[0].bytesBase64Encoded;
    } else if (data.predictions?.[0]?.b64Image) {
      b64 = data.predictions[0].b64Image;
    } else if (data.candidates?.[0]?.content?.parts) {
      const imgPart = data.candidates[0].content.parts.find((p) => p.inlineData?.data);
      if (imgPart) b64 = imgPart.inlineData.data;
    }
    if (!b64) {
      console.error('[generate-image] unexpected response shape:', JSON.stringify(data).slice(0, 500));
      return res.status(500).json({ error: 'No image in Imagen response' });
    }
    res.json({ imageBase64: b64, mimeType: 'image/png' });
  } catch (err) {
    console.error('[generate-image]', err);
    res.status(500).json({ error: err.message || 'Image generation failed' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

// Start server even if MongoDB fails (image gen, etc. work without DB)
app.listen(PORT, () => {
  console.log(`Server on http://localhost:${PORT}`);
  connect()
    .then(() => console.log('MongoDB connected'))
    .catch((err) => {
      console.warn('MongoDB not connected:', err.message, '- auth/sessions disabled, image gen works');
    });
});
