#!/bin/bash

echo "🇮🇳 Starting PEHRA — Offline Intelligence Engine..."

cd "$(dirname "$0")"

# Start backend
echo "→ Starting local backend..."
if lsof -ti :8000 >/dev/null 2>&1; then
    echo "✓ Backend already running on :8000"
else
    uvicorn api:app --host 127.0.0.1 --port 8000 > backend.log 2>&1 &
    echo "✓ Backend started on http://127.0.0.1:8000"
fi

# Start frontend
echo "→ Starting local frontend..."
sleep 2

if lsof -ti :3000 >/dev/null 2>&1; then
    echo "✓ Frontend already running on :3000"
else
    npx serve out -l 3000 > frontend.log 2>&1 &
    echo "✓ Frontend started on http://localhost:3000"
fi

sleep 3

echo ""
echo "======================================"
echo "🇮🇳 PEHRA OFFLINE MODE READY"
echo "======================================"
echo "Open: http://localhost:3000"
echo "Backend: http://127.0.0.1:8000"
echo "======================================"

open http://localhost:3000
