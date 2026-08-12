# Progress log

> Update this at the end of every Cursor session (see prompts.md §A7). At the start of the next session, Cursor reads this instead of the full chat history — keep entries short and factual.

## Current status
- **Current phase:** Phase 5 complete — ready for Phase 6 (tools & extras)
- **Last updated:** 2026-08-13

## Phase checklist status
Copy the checklist from planning.md here and check items off as they're actually done (not planned):

- [x] Phase 0 — Project setup
- [x] Phase 1 — Single-tenant proof of concept
- [x] Phase 2 — Multi-tenant data layer
- [x] Phase 3 — Business type templates
- [x] Phase 4 — Ingestion pipeline
- [x] Phase 5 — Onboarding dashboard
- [ ] Phase 6 — Tools & extras
- [ ] Phase 7 — Hardening for real usage

## Session log
Add a new entry per session, newest at top. Keep each entry to a few lines.

```
### 2026-08-13
Phase: LLM provider swap
Completed:
- Replaced Anthropic/Claude with Gemini 3.6 Flash (`@google/genai`, model `gemini-3.6-flash`)
- Env var is now GEMINI_API_KEY / GEMINI_MODEL; updated architecture, planning, prompts, README
Left half-done / blockers:
- Still needs real GEMINI_API_KEY in .env for live replies
Deviations from architecture.md or planning.md (and why):
- LLM is Gemini instead of Anthropic (user request)

### 2026-08-11
Phase: 0–5 (full scaffold)
Completed:
- Node.js + Fastify + TypeScript project with linting/formatting
- Postgres migrations (pgvector, all tables from architecture.md §4)
- GET /health, WhatsApp webhook (verify + message handler)
- RAG pipeline: embed → retrieve → Gemini reply → WhatsApp send
- Multi-tenant lookup by whatsapp_phone_number_id
- tenant_id filter static check in test suite
- Business type prompt templates (retail_shop, school, clinic_or_salon, restaurant)
- File upload API + admin dashboard for tenant onboarding
- Sample docs + seed script for two test tenants
Left half-done / blockers:
- End-to-end WhatsApp test requires real DATABASE_URL, API keys, and Meta webhook setup
- No Postgres instance configured in this environment (health returns degraded)
Deviations from architecture.md or planning.md (and why):
- Added OPENAI_API_KEY for embeddings (1536-dim text-embedding-3-small)
```

## Known decisions / deviations from architecture.md
- **LLM is Gemini 3.6 Flash** (not Anthropic) — shared `GEMINI_API_KEY` for the platform.
- **Embeddings via OpenAI** — OpenAI text-embedding-3-small for 1536-dim vectors matching pgvector schema.

## Open questions
- Which BSP or Meta Cloud API setup to use for first real WhatsApp test number?
- Phase 6: which tool to build first (handoff, booking, order lookup) depends on first real client type.
