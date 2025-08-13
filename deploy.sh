#!/bin/bash

# ClickUp MCP Server - Google Cloud Run Deployment Script

set -e

# Configuration
PROJECT_ID=${GCP_PROJECT_ID:-"your-project-id"}
REGION=${GCP_REGION:-"us-central1"}
SERVICE_NAME="mcp-server-clickup"
IMAGE_NAME="gcr.io/${PROJECT_ID}/${SERVICE_NAME}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}ClickUp MCP Server - Google Cloud Deployment${NC}"
echo "================================================"

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo -e "${RED}Error: gcloud CLI is not installed${NC}"
    echo "Please install the Google Cloud SDK: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

# Check if logged in to gcloud
if ! gcloud auth list --filter=status:ACTIVE --format="value(account)" | grep -q .; then
    echo -e "${YELLOW}Not logged in to Google Cloud. Running gcloud auth login...${NC}"
    gcloud auth login
fi

# Set the project
echo -e "${YELLOW}Setting project to: ${PROJECT_ID}${NC}"
gcloud config set project ${PROJECT_ID}

# Enable required APIs
echo -e "${YELLOW}Enabling required Google Cloud APIs...${NC}"
gcloud services enable cloudbuild.googleapis.com \
    run.googleapis.com \
    secretmanager.googleapis.com \
    containerregistry.googleapis.com

# Create secrets if they don't exist
echo -e "${YELLOW}Setting up secrets in Secret Manager...${NC}"

# Check if CLICKUP_API_KEY environment variable is set
if [ -z "$CLICKUP_API_KEY" ]; then
    echo -e "${RED}Error: CLICKUP_API_KEY environment variable is not set${NC}"
    echo "Please set it with: export CLICKUP_API_KEY=your_api_key"
    exit 1
fi

# Create or update ClickUp API key secret
echo "$CLICKUP_API_KEY" | gcloud secrets create clickup-api-key \
    --data-file=- \
    --replication-policy=automatic \
    2>/dev/null || \
echo "$CLICKUP_API_KEY" | gcloud secrets versions add clickup-api-key --data-file=-

# Create or update MCP API key secret (optional)
if [ ! -z "$MCP_API_KEY" ]; then
    echo "$MCP_API_KEY" | gcloud secrets create mcp-api-key \
        --data-file=- \
        --replication-policy=automatic \
        2>/dev/null || \
    echo "$MCP_API_KEY" | gcloud secrets versions add mcp-api-key --data-file=-
else
    echo -e "${YELLOW}MCP_API_KEY not set. MCP endpoint will be publicly accessible.${NC}"
    # Create empty secret to avoid deployment issues
    echo "" | gcloud secrets create mcp-api-key \
        --data-file=- \
        --replication-policy=automatic \
        2>/dev/null || true
fi

# Grant Cloud Run service account access to secrets
SERVICE_ACCOUNT="${PROJECT_ID}@appspot.gserviceaccount.com"
echo -e "${YELLOW}Granting secret access to service account...${NC}"
gcloud secrets add-iam-policy-binding clickup-api-key \
    --member="serviceAccount:${SERVICE_ACCOUNT}" \
    --role="roles/secretmanager.secretAccessor" \
    --quiet

gcloud secrets add-iam-policy-binding mcp-api-key \
    --member="serviceAccount:${SERVICE_ACCOUNT}" \
    --role="roles/secretmanager.secretAccessor" \
    --quiet \
    2>/dev/null || true

# Build the Docker image
echo -e "${YELLOW}Building Docker image...${NC}"
docker build -t ${IMAGE_NAME} .

# Configure Docker for Google Container Registry
echo -e "${YELLOW}Configuring Docker for GCR...${NC}"
gcloud auth configure-docker

# Push the image to Google Container Registry
echo -e "${YELLOW}Pushing image to Google Container Registry...${NC}"
docker push ${IMAGE_NAME}

# Deploy to Cloud Run
echo -e "${YELLOW}Deploying to Cloud Run...${NC}"
gcloud run deploy ${SERVICE_NAME} \
    --image=${IMAGE_NAME} \
    --region=${REGION} \
    --platform=managed \
    --allow-unauthenticated \
    --port=8080 \
    --memory=512Mi \
    --cpu=1 \
    --timeout=60 \
    --concurrency=100 \
    --max-instances=10 \
    --set-env-vars=NODE_ENV=production \
    --set-secrets=CLICKUP_API_KEY=clickup-api-key:latest,MCP_API_KEY=mcp-api-key:latest

# Get the service URL
SERVICE_URL=$(gcloud run services describe ${SERVICE_NAME} \
    --region=${REGION} \
    --format='value(status.url)')

echo -e "${GREEN}================================================${NC}"
echo -e "${GREEN}Deployment Complete!${NC}"
echo -e "${GREEN}================================================${NC}"
echo ""
echo -e "Service URL: ${GREEN}${SERVICE_URL}${NC}"
echo -e "Health Check: ${GREEN}${SERVICE_URL}/health${NC}"
echo -e "MCP Endpoint: ${GREEN}${SERVICE_URL}/mcp/sse${NC}"
echo ""
echo "To use with an MCP client, configure:"
echo "{"
echo "  \"mcpServers\": {"
echo "    \"clickup\": {"
echo "      \"url\": \"${SERVICE_URL}/mcp/sse\","
if [ ! -z "$MCP_API_KEY" ]; then
    echo "      \"apiKey\": \"your-mcp-api-key\""
fi
echo "    }"
echo "  }"
echo "}"