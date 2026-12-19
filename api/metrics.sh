#!/bin/sh
# Operational event totals, not unique visitors or independently verified leads.
set -eu
cd "$(dirname "$0")"
npx wrangler d1 execute kuga-entry-check-metrics --remote --command "SELECT day,event,source,total FROM metrics WHERE source != 'test' AND day >= date('now','-30 days') ORDER BY day DESC,event,source;"
