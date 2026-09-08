#!/bin/bash
# Local / manual convenience only — NOT the production deploy path (Render builds
# the Docker image and runs its CMD).
#
# Mirrors the container: apply pending migrations, then start the server.
# See Docs/HANDOVER_OPERATIONS.md §"Deploying a schema change" and audit log #71.
cd backend
npm run migrate:deploy && npm start
