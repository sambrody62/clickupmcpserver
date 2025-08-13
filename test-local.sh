#!/bin/bash

# Test script for local MCP ClickUp server

echo "Testing ClickUp MCP Server locally..."
echo "======================================"

# Check if .env file exists
if [ ! -f .env ]; then
    echo "Creating .env file from example..."
    cp .env.example .env
    echo "Please edit .env and add your CLICKUP_API_KEY"
    exit 1
fi

# Start the server in the background
echo "Starting server..."
npm run dev &
SERVER_PID=$!

# Wait for server to start
sleep 3

# Test health endpoint
echo "Testing health endpoint..."
curl -s http://localhost:8080/health | jq .

# Test MCP SSE endpoint (without API key)
echo ""
echo "Testing MCP SSE endpoint..."
curl -s -H "Accept: text/event-stream" http://localhost:8080/mcp/sse &
CURL_PID=$!

# Let it run for 2 seconds
sleep 2

# Kill the curl process
kill $CURL_PID 2>/dev/null

# Kill the server
echo ""
echo "Stopping server..."
kill $SERVER_PID 2>/dev/null

echo ""
echo "Test complete!"
echo ""
echo "To deploy to Google Cloud, run:"
echo "  export GCP_PROJECT_ID='your-project-id'"
echo "  export CLICKUP_API_KEY='your-clickup-api-key'"
echo "  ./deploy.sh"