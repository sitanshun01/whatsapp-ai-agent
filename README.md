# WhatsApp Business Agent Platform

A multi-tenant platform for deploying WhatsApp AI agents for small businesses (shops,
schools, clinics, salons, restaurants...). Give a client's WhatsApp number a document set
about their business, and customers can ask it questions and get grounded answers.

**One deployment, one LLM API key, many clients.** Onboarding a new client is a config
row and a document upload — not new infrastructure. See `architecture.md` for why and how.

## Project docs

| File | Purpose |
|---|---|
| `architecture.md` | System design — tech stack, data model, multi-tenancy, WhatsApp integration |
| `planning.md` | Phased build roadmap — work through this in order |
| `prompts.md` | Cursor build prompts (paste per phase) + runtime agent system prompt templates |
| `progress.md` | Session-to-session progress log — update at the end of every Cursor session |

If you're building this with Cursor: start every session by pasting the "A0 — Session
start" prompt from `prompts.md`, and end every session with the "A7 — End of session"
prompt. This keeps Cursor from losing context between sessions without you having to
re-explain the whole project each time.

## Setup

1. Clone the repo and install dependencies:
   ```bash
   npm install
   ```

2. Start Postgres with pgvector (local Docker):
   ```bash
   docker compose up -d
   ```

3. Copy `.env.example` to `.env` and fill in:
   - `GEMINI_API_KEY` — one shared key for the whole platform (Gemini 3.6 Flash)
   - `OPENAI_API_KEY` — for text embeddings (1536-dim)
   - `DATABASE_URL` — e.g. `postgresql://whatsapp:whatsapp@localhost:5432/whatsapp_agent`
   - `WHATSAPP_TOKEN` / `WHATSAPP_VERIFY_TOKEN` — from Meta Cloud API or your BSP

4. Run migrations and seed sample data:
   ```bash
   npm run migrate
   npm run seed    # creates two sample tenants with embedded docs
   ```

5. Start the server:
   ```bash
   npm run dev
   ```

6. Confirm `GET /health` returns 200 and open the admin dashboard at `/admin`.

7. Point your WhatsApp webhook (Meta Cloud API or BSP dashboard) at:
   `https://your-domain/webhook/whatsapp`

## Onboarding a new client

Once Phase 5 (`planning.md`) is built, this is done through the dashboard: pick a
business type, upload their documents, done. Until then, it's done directly against the
database — insert a row into `tenants` with their `whatsapp_phone_number_id` and
`business_type`, then upload their docs through the ingestion endpoint from Phase 4.

Each client needs their own WhatsApp Business phone number registered with Meta/your BSP
— that part can't be shared, since customers message a specific business's number.
Everything behind that number (the server, the database, the LLM) is shared.

## How business data should be provided

**Markdown (`.md`) is the preferred format for everything a client gives you** — pricing
lists, FAQs, hours, policies, service menus, whatever. Reasons:

- It chunks cleanly by heading, which makes retrieval more accurate than chunking a raw
  PDF or Word doc.
- It's plain text, so there's no parsing ambiguity (tables in PDFs and Word docs are
  notoriously unreliable to extract).
- It's easy for you to review and clean up before it goes live for a client.

If a client only has a PDF, Word doc, or spreadsheet, convert it to markdown yourself
before uploading (or let the ingestion pipeline's PDF/DOCX conversion step handle it —
see `architecture.md` §7 — but a manual pass for anything with pricing tables or
structured data is worth the few minutes, since automatic table extraction is where
these conversions most often go wrong).

Rough structure that works well for a business doc:

```markdown
# {Business name}

## Hours
...

## Pricing
| Service | Price |
|---|---|
| ... | ... |

## FAQ
### Do you offer X?
...

## Policies
...
```

Keep each section focused — the ingestion pipeline chunks by heading, so a section that
mixes unrelated topics will retrieve worse than two clean, separate sections.

## Status

See `progress.md` for current build status.
