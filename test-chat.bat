@echo off
cd C:\Projects\Bechedaw\bechedaw-server
set NODE_ENV=development
curl -s -X POST http://localhost:4000/api/ai/chat?question=Find+products+for+me -w "\nHTTP_STATUS: %http_code" 2>&1