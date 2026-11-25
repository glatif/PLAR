#!/usr/bin/env bash
# Saves what the case study left in the live database (AI runs, activity) before the demo data is reset.
# Usage: case-study/results/export.sh [PLAR-2026-101] > case-study/results/<date>.json     Synthetic data only.
set -euo pipefail
cd "$(dirname "$0")/../.." && . server/common.sh
REF="${1:-PLAR-2026-101}"; [[ $REF =~ ^PLAR-[0-9]{4}-[0-9]+$ ]] || exit 1
ssh "${SSH_OPTS[@]}" "$TARGET" "docker exec -i ${PLAR_DB:-plar-api-db} psql -U postgres -d postgres -tA" <<SQL
select jsonb_pretty(jsonb_build_object(
  'case', c.reference, 'stage', c.stage,
  'ai_runs', (select jsonb_agg(jsonb_build_object('at', r.created_at, 'feature', r.feature, 'model', r.model, 'status', r.status, 'seconds', round(r.duration_ms / 1000.0, 1), 'tokens_in', r.tokens_in, 'tokens_out', r.tokens_out,
     'cost_usd', r.cost, 'masked', r.masked_count, 'characters_sent', length(r.input_masked), 'marked', r.human_action, 'error', r.error, 'answer', r.output) order by r.created_at)
     from ai_runs r where r.case_id = c.id),
  'activity', (select jsonb_agg(jsonb_build_object('at', e.occurred_at, 'kind', e.kind, 'title', e.title) order by e.occurred_at) from case_events e where e.case_id = c.id)))
from cases c where c.reference = '$REF';
SQL
