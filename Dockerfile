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

# Apply pending migrations, THEN start the server.
#
# Ideally this would be a separate deploy phase (Render Pre-Deploy Command) so a
# bad migration aborts the deploy without touching the running container — but
# that is paid-only, and this is a free Docker service, so the container start
# command is the only hook available (see Docs/HANDOVER_OPERATIONS.md §9 and
# audit log #71).
#
# `run-migrations.js` exits non-zero on failure, so `&&` stops the server from
# starting. The new container then never passes its /health check and Render's
# zero-downtime deploy keeps the PREVIOUS version live and marks the new deploy
# failed — provided the old container is still warm. The gap: a free service
# that has spun down has no old container to fall back to, so a broken migration
# landing while cold can still cause an outage (this is what happened in #15).
# The real fix is coupled to BL-04 (paid instance → Pre-Deploy Command + no
# spin-down) or BL-30 (switch to a native Node service, which has a free Build
# Command).
CMD ["sh", "-c", "node scripts/run-migrations.js && node src/server.js"]
