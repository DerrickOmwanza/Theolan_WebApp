#!/bin/bash
# Local / manual convenience only — NOT the production deploy path.
#
# Production runs database migrations as a SEPARATE deploy step (Render Build
# Command or Pre-Deploy Command: `npm run migrate:deploy`), never on server
# start, so a bad migration cannot crash-loop the running service. See
# Docs/HANDOVER_OPERATIONS.md §"Deploying a schema change" and audit log #71.
#
# This script just starts the server, matching `npm start`. To apply migrations
# locally, run `cd backend && npm run migrate:latest` yourself first.
cd backend
npm start
