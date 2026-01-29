const express = require('express');
const bodyParser = require('body-parser');
const redis = require('redis');
require('dotenv').config();

const app = express();
app.use(bodyParser.json());

// Redis client
const client = redis.createClient({ url: process.env.REDIS_URL });
client.connect();

// Health check
app.get('/api/healthz', async (req, res) => {
  try {
    await client.ping();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false });
  }
});

// Create paste
app.post('/api/pastes', async (req, res) => {
  const { content, ttl_seconds, max_views } = req.body;
  if (!content || typeof content !== 'string' || content.trim() === '') {
    return res.status(400).json({ error: 'Invalid content' });
  }
  if (ttl_seconds && ttl_seconds < 1) {
    return res.status(400).json({ error: 'Invalid ttl_seconds' });
  }
  if (max_views && max_views < 1) {
    return res.status(400).json({ error: 'Invalid max_views' });
  }

  const id = Math.random().toString(36).substring(2, 10);
  const paste = {
    content,
    ttl_seconds: ttl_seconds || null,
    max_views: max_views || null,
    created_at: Date.now(),
    views: 0
  };

  await client.set(id, JSON.stringify(paste));
  if (ttl_seconds) {
    await client.expire(id, ttl_seconds);
  }

  res.json({ id, url: `${process.env.BASE_URL}/p/${id}` });
});

// Fetch paste (API)
app.get('/api/pastes/:id', async (req, res) => {
  const id = req.params.id;
  const data = await client.get(id);
  if (!data) return res.status(404).json({ error: 'Paste not found' });

  const paste = JSON.parse(data);

  // Deterministic time
  let now = Date.now();
  if (process.env.TEST_MODE === '1' && req.headers['x-test-now-ms']) {
    now = parseInt(req.headers['x-test-now-ms']);
  }

  // TTL check
  if (paste.ttl_seconds && now > paste.created_at + paste.ttl_seconds * 1000) {
    return res.status(404).json({ error: 'Paste expired' });
  }

  // View count check
  if (paste.max_views !== null) {
    if (paste.views >= paste.max_views) {
      return res.status(404).json({ error: 'View limit exceeded' });
    }
    paste.views += 1;
    await client.set(id, JSON.stringify(paste));
  }

  res.json({
    content: paste.content,
    remaining_views: paste.max_views ? paste.max_views - paste.views : null,
    expires_at: paste.ttl_seconds
      ? new Date(paste.created_at + paste.ttl_seconds * 1000).toISOString()
      : null
  });
});

// View paste (HTML)
app.get('/p/:id', async (req, res) => {
  const id = req.params.id;
  const data = await client.get(id);
  if (!data) return res.status(404).send('Paste not found');

  const paste = JSON.parse(data);

  let now = Date.now();
  if (process.env.TEST_MODE === '1' && req.headers['x-test-now-ms']) {
    now = parseInt(req.headers['x-test-now-ms']);
  }
  if (paste.ttl_seconds && now > paste.created_at + paste.ttl_seconds * 1000) {
    return res.status(404).send('Paste expired');
  }
  if (paste.max_views !== null && paste.views >= paste.max_views) {
    return res.status(404).send('View limit exceeded');
  }

  paste.views += 1;
  await client.set(id, JSON.stringify(paste));

  res.send(`<html><body><pre>${paste.content}</pre></body></html>`);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server running on ${port}`));
