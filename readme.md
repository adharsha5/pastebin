# Pastebin-Lite

A minimal pastebin-like app built with Node.js + Express, deployed on Vercel.

## Features
- Create text pastes
- Shareable URL
- Optional TTL expiry
- Optional view-count limit

## Persistence
Uses Upstash Redis for persistence.

## Run Locally
```bash
npm install
npm start


## After run open window power shell paste the content and it give a link:
Invoke-WebRequest -Uri "http://localhost:3000/api/pastes" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"content":"ADS","ttl_seconds":60,"max_views":2}'
