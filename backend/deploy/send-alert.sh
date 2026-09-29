#!/bin/bash
# Sends an operational alert email via the VPS's own msmtp relay (audit #148).
#
# Reuses the app's existing Brevo account — same host/port/user/password already
# in backend/.env, copied once into /root/.msmtprc (root-only, never committed).
# No new third-party account, nothing new to manage.
#
# Usage: bash deploy/send-alert.sh "<subject>" "<message body>"

set -euo pipefail

SUBJECT="${1:?usage: send-alert.sh <subject> <message>}"
BODY="${2:?usage: send-alert.sh <subject> <message>}"
TO="info@theolanalumint.co.ke"

# A blank line between the header block and the body is required by email format
# (RFC 5322) — leaving it out gets the message rejected outright ("header parsing
# error"), which is exactly what happened the first time this was tested by hand.
printf "Subject: %s\n\n%s\n\nSent automatically by the VPS at %s.\n" \
  "$SUBJECT" "$BODY" "$(date -Iseconds)" | msmtp "$TO"
