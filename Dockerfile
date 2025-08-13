# Use Node.js 20 slim image
FROM node:20-slim

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (production only)
RUN npm ci --only=production

# Copy TypeScript configuration and source files
COPY tsconfig.json ./
COPY src ./src

# Install TypeScript globally for building
RUN npm install -g typescript

# Build the TypeScript code
RUN tsc

# Remove TypeScript after building
RUN npm uninstall -g typescript

# Expose port (Cloud Run uses 8080 by default)
EXPOSE 8080

# Set environment variables for production
ENV NODE_ENV=production

# Start the server
CMD ["node", "dist/index.js"]