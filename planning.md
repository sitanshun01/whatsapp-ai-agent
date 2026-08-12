# Planning — Phased Build Roadmap

> Work through phases in order. Do not start a phase until the previous one's "Definition of done" is met. At the end of every session, update progress.md before stopping — this is what lets a fresh Cursor session pick up without re-reading the whole history.

## Phase 0 — Project setup
- [ ] Init repo, package manager, linting/formatting
- [ ] Postgres instance (Supabase recommended) + enable `pgvector` extension
- [ ] Env vars scaffolded: `GEMINI_API_KEY`, `DATABASE_URL`, `WHATSAPP_TOKEN`, `WHATSAPP_VERIFY_TOKEN`
- [ ] Basic server boots and responds to a health-check route

**Definition of done:** `GET /health` returns 200 on a deployed instance.

## Phase 1 — Single-tenant proof of concept
- [ ] Hardcode ONE tenant (no dashboard, no tenants table yet — just a config object)
- [ ] Manually chunk + embed one business's sample docs into pgvector
- [ ] Build the WhatsApp webhook: receive message → retrieve chunks → call Gemini → reply
- [ ] Verify end-to-end on a real WhatsApp test number

**Definition of done:** You can message a WhatsApp test number and get an answer grounded in the sample docs.

## Phase 2 — Multi-tenant data layer
- [ ] Create `tenants`, `documents`, `document_chunks`, `conversations`, `messages`, `usage_log` tables (see architecture.md §4)
- [ ] Refactor Phase 1's hardcoded config into a `tenants` row lookup by `whatsapp_phone_number_id`
- [ ] Every query touching `document_chunks`/`conversations`/`messages` filters by `tenant_id` — add a lightweight test that fails if a query is missing this filter
- [ ] Add token usage logging to `usage_log` per request

**Definition of done:** Two different tenants (two test WhatsApp numbers) get correctly isolated answers from the same running deployment.

## Phase 3 — Business type templates
- [ ] Write system prompt templates for 3-4 business types (see prompts.md §B): retail shop, school, clinic/salon
- [ ] `tenants.business_type` selects the template; `system_prompt_override` can replace it per-client
- [ ] Test each template against its business type's sample docs

**Definition of done:** Switching a tenant's `business_type` visibly changes tone/behavior without code changes.

## Phase 4 — Ingestion pipeline
- [ ] File upload endpoint (accepts `.md`, converts PDF/DOCX to markdown/text)
- [ ] Chunking by markdown heading, embedding, storage tied to `document_id` + `tenant_id`
- [ ] Re-upload of an existing document replaces old chunks instead of duplicating
- [ ] Basic error handling for malformed/empty files

**Definition of done:** Uploading a new client's docs via API (no UI yet) makes them immediately answerable on WhatsApp.

## Phase 5 — Onboarding dashboard (thin UI)
- [ ] Simple admin UI: create tenant, pick business type, upload docs, see status
- [ ] "Deploy" action = insert tenant row + trigger ingestion — no separate deploy step
- [ ] View recent conversations per tenant (basic support/debugging view)

**Definition of done:** You can onboard a new client end-to-end without touching code or the database directly.

## Phase 6 — Tools & extras (pick based on real client needs, don't build all speculatively)
- [ ] Human handoff (flag conversation, notify business owner)
- [ ] Appointment booking tool (if a school/clinic client needs it)
- [ ] Order/status lookup tool (if a shop client needs it)

**Definition of done:** At least one tool is live for at least one real client.

## Phase 7 — Hardening for real usage
- [ ] Rate limiting per tenant
- [ ] Cost caps / alerting per tenant from `usage_log`
- [ ] Basic monitoring/error alerting on the webhook
- [ ] Postgres row-level security on tenant_id (defense in depth beyond app-level filtering)

**Definition of done:** You'd be comfortable onboarding a paying client without watching logs manually.

---

## Working agreement for Cursor sessions
- One phase (or one checklist item, if the phase is large) per session where reasonable.
- Never skip ahead to a later phase's checklist item because it seems easy — dependencies matter (e.g. Phase 3 templates need Phase 2's tenant table).
- If a session ends mid-phase, log exactly which checklist items are done in progress.md before stopping.
