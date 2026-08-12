# Architecture — WhatsApp Business Agent Platform

> Read this file before making structural changes. It's the source of truth for how the system is shaped. If you change something here, update this file in the same session.

## 1. What this is

A multi-tenant platform that lets one operator (you) onboard many small businesses (shops, schools, clinics, salons...) and give each of them a WhatsApp AI agent that answers customer questions using that business's own documents (pricing, FAQs, hours, policies).

**Core principle: one shared deployment, many tenants.** Adding a new client is a config row + a document upload — never a new server, new API key, or new codebase.

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js (Fastify or Express) or Python (FastAPI) | Pick whichever you're faster in. Examples below assume Node. |
| Database | PostgreSQL (Supabase is fine) | Tenant config, conversations, message logs |
| Vector store | pgvector (inside the same Postgres) | Avoids running a second DB service early on; migrate to Pinecone/Qdrant only if scale demands it |
| LLM | Google Gemini API (`gemini-3.6-flash`), single shared API key | See §5 |
| WhatsApp | Meta Cloud API direct, or a BSP (360dialog / Gupshup / Interakt) | See §6 |
| File storage | Supabase Storage or S3 | Raw uploaded business docs |
| Hosting | Single Railway/Render/Fly.io service to start | No Kubernetes, no microservices until well past 5-10 clients |

## 3. High-level flow

```
Client onboarding (dashboard)
        │
        ▼
Upload business docs (.md preferred) ──► Ingestion pipeline
        │                                  (parse → chunk → embed)
        ▼                                        │
tenants table (config row)                       ▼
        │                              tenant-scoped vectors (pgvector,
        │                              filtered by tenant_id)
        │                                        │
        ▼                                        │
WhatsApp webhook (single endpoint) ───────────────┤
        │                                         │
   resolve tenant_id from                         │
   incoming phone_number_id                       │
        │                                         │
        ▼                                         ▼
              Agent orchestration (per request)
              - retrieve top-k chunks for this tenant
              - build system prompt from tenant's business_type template
              - call Gemini with retrieved context + tools
              - send reply back via WhatsApp API
```

## 4. Data model (Postgres)

```sql
tenants
  id            uuid pk
  business_name text
  business_type text        -- 'retail_shop' | 'school' | 'clinic' | 'salon' | 'restaurant' | ...
  whatsapp_phone_number_id text unique   -- from Meta/BSP, this is the routing key
  system_prompt_override text null       -- optional, else use template by business_type
  status        text        -- 'active' | 'paused' | 'onboarding'
  created_at    timestamptz

documents
  id            uuid pk
  tenant_id     uuid fk -> tenants.id
  filename      text
  raw_storage_path text
  uploaded_at   timestamptz

document_chunks
  id            uuid pk
  tenant_id     uuid fk -> tenants.id   -- always filter by this, never skip it
  document_id   uuid fk -> documents.id
  content       text
  embedding     vector(1536)            -- match embedding model dims
  created_at    timestamptz

conversations
  id            uuid pk
  tenant_id     uuid fk -> tenants.id
  customer_phone text
  created_at    timestamptz

messages
  id            uuid pk
  conversation_id uuid fk -> conversations.id
  role          text   -- 'customer' | 'agent'
  content       text
  created_at    timestamptz

usage_log
  id            uuid pk
  tenant_id     uuid fk -> tenants.id
  input_tokens  int
  output_tokens int
  created_at    timestamptz
```

`tenant_id` is the isolation boundary. Every query against `document_chunks`, `conversations`, and `messages` MUST filter by `tenant_id`. There is no separate database per tenant — isolation is enforced in application code (and ideally Postgres row-level security once you have real client data).

## 5. LLM API key policy

**One Gemini API key for the whole platform, always.** Never provision a key per client — it buys nothing useful for billing isolation, and it's operational overhead for no benefit. Cost tracking per client happens in `usage_log`, not in key management. Log input/output tokens against `tenant_id` on every call so you can bill or cap usage per client from your own database.

## 6. WhatsApp connection

Each **client** needs their own WhatsApp Business phone number — this is the one thing that genuinely can't be shared, since customers message a specific business's number. Two ways to provision numbers:

- **Meta Cloud API direct** — cheapest, but you handle business verification and message-template approval yourself per client.
- **BSP (360dialog, Gupshup, Interakt, WATI)** — costs more per message, but handles number provisioning and compliance, which matters when onboarding non-technical small business owners.

Regardless of which you pick: **one webhook endpoint on your one deployment** receives all messages from all client numbers. Meta/the BSP includes a `phone_number_id` in every webhook payload — that's what you look up in `tenants.whatsapp_phone_number_id` to resolve which tenant the message belongs to. Adding client #6 is a row insert, not a new deployment.

## 7. Ingestion pipeline

1. Client uploads files via the onboarding dashboard (`.md` preferred — see README for why).
2. Non-markdown files (PDF, DOCX) get converted to markdown/plain text server-side before chunking.
3. Chunk by heading/section where possible (markdown headings are natural chunk boundaries) rather than fixed-size sliding windows — pricing tables and FAQs read better as whole sections.
4. Embed each chunk, store with `tenant_id` and `document_id`.
5. Re-ingestion (client updates their price list) should delete old chunks for that `document_id` and re-embed, not accumulate stale duplicates.

## 8. Agent orchestration

Per incoming WhatsApp message:
1. Resolve `tenant_id` from `phone_number_id`.
2. Load or create the `conversation` for this `customer_phone` + `tenant_id`.
3. Embed the incoming message, retrieve top-k chunks from `document_chunks` filtered by `tenant_id`.
4. Build the system prompt: base template for `tenant.business_type` (see prompts.md) + retrieved context + any tenant-specific override.
5. Call Gemini (`gemini-3.6-flash`) with the system prompt, retrieved context, and recent conversation history.
6. If the agent invokes a tool (booking, order status, human handoff), execute it.
7. Send the reply back via the WhatsApp API, log the message pair.

## 9. What NOT to build yet

- No per-client servers or containers.
- No Kubernetes / service mesh.
- No custom vector DB service — pgvector is enough until proven otherwise.
- No fine-tuning — retrieval + a good system prompt covers this use case.
- No multi-region — one region is fine until latency complaints appear.

Revisit this list only when you have 15-20+ active clients and real bottleneck data, not before.
