# Minimal Dockerfile for Render
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production
EXPOSE 3000

COPY backend/package*.json ./

RUN npm install --only=production

COPY backend/src ./src
COPY backend/migrations ./migrations
COPY backend/seeds ./seeds
COPY backend/scripts ./scripts
COPY backend/knexfile.js ./
COPY backend/jest.config.js ./

# Start the server ONLY. Database migrations run as a separate deploy step
# (Render Pre-Deploy Command / Build Command: `npm run migrate:deploy`), never
# on container start, so a bad migration aborts the deploy instead of
# crash-looping the service. See Docs/HANDOVER_OPERATIONS.md and audit log #71.
CMD ["node", "src/server.js"]
