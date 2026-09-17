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

---

## Prerequisites

- Node.js 20+
- PostgreSQL with the `pgvector` extension (local Docker via `docker compose`, or Supabase)
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)
- An OpenAI API key (used only for embeddings)
- Optional for live WhatsApp: Meta Cloud API / BSP token + a public HTTPS URL for the webhook

---

## 1. Install and configure

```bash
npm install
cp .env.example .env
```

Edit `.env`:

| Variable | Required | What it is |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Shared Gemini key (`gemini-3.6-flash`) |
| `OPENAI_API_KEY` | Yes | Embeddings (`text-embedding-3-small`, 1536 dims) |
| `DATABASE_URL` | Yes | Postgres connection string |
| `WHATSAPP_TOKEN` | For live WhatsApp | Meta / BSP access token |
| `WHATSAPP_VERIFY_TOKEN` | For live WhatsApp | Any secret string you choose; Meta must match it |
| `PORT` | No | Defaults to `3000` |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.6-flash` |

Local Postgres example (matches `docker-compose.yml`):

```bash
DATABASE_URL=postgresql://whatsapp:whatsapp@localhost:5432/whatsapp_agent
```

Start the database:

```bash
docker compose up -d
```

If you use Supabase instead: create a project, enable the **pgvector** extension, and paste the connection string into `DATABASE_URL`.

---

## 2. Migrate, seed, and run

```bash
npm run migrate   # creates tables + enables pgvector
npm run seed      # optional: two sample tenants + sample markdown docs
npm run dev       # http://localhost:3000
```

Check health:

```bash
curl http://localhost:3000/health
```

You want `"status":"ok"` and `"database":"connected"`.

Open the admin UI:

```
http://localhost:3000/admin
```

Useful scripts:

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with reload |
| `npm start` | Production (`npm run build` first) |
| `npm run migrate` | Apply SQL migrations |
| `npm run seed` | Load sample tenants + docs |
| `npm test` | Unit / isolation checks |

---

## 3. Onboard a business (tenant)

Every client is one **tenant**. Do this from the admin UI (recommended) or the API.

### Via admin UI

1. Go to `http://localhost:3000/admin`
2. Click **+ New Tenant**
3. Fill in:
   - **Business name** — shown in replies (e.g. `Sunny Side Bakery`)
   - **Business type** — picks the system prompt template (`retail_shop`, `school`, `clinic_or_salon`, `restaurant`)
   - **WhatsApp Phone Number ID** — from Meta / your BSP (routing key for incoming messages)
   - **System prompt override** — optional; if set, replaces the business-type template
4. Submit → you land on that tenant’s page

Status starts as `onboarding`. After docs are uploaded, click **Deploy (activate tenant)** so WhatsApp messages get real answers.

### Via API (optional)

Create a tenant by inserting into Postgres, or use the admin form. Then activate:

```bash
curl -X POST http://localhost:3000/api/tenants/<TENANT_ID>/activate
```

---

## 4. Upload business documents (markdown)

The agent only knows what you upload. Prefer **`.md`**. Also accepted: `.txt`, `.pdf`, `.docx`.

### Option A — Admin UI (easiest)

1. Open `http://localhost:3000/admin`
2. Click the tenant
3. Under **Upload Documents**, choose a file and click **Upload**
4. Confirm the table shows the filename and a non-zero **Chunks** count
5. Click **Deploy (activate tenant)** if status is still `onboarding`

Re-uploading the **same filename** for the same tenant replaces the old chunks (no duplicates).

### Option B — API upload

```bash
curl -X POST http://localhost:3000/api/tenants/<TENANT_ID>/documents \
  -F "file=@./path/to/business-info.md"
```

Example response:

```json
{
  "success": true,
  "documentId": "...",
  "chunkCount": 5,
  "filename": "business-info.md"
}
```

### What happens on upload

1. File is saved under `uploads/<tenant_id>/<filename>`
2. Parsed to text/markdown (PDF/DOCX converted)
3. Split by markdown headings (`#` / `##` / `###`)
4. Each chunk is embedded and stored in `document_chunks` with that `tenant_id`
5. At chat time, only that tenant’s chunks are retrieved

---

## 5. How to prepare and handle business data properly

Treat uploaded docs as the **source of truth** the agent is allowed to use. Bad docs → bad answers.

### Preferred format: Markdown

Use clear headings. The pipeline chunks by heading, so each section should be one topic.

```markdown
# Sunny Side Bakery

## Hours
- Monday–Friday: 7:00 AM – 6:00 PM
- Saturday: 8:00 AM – 4:00 PM
- Sunday: Closed

## Pricing
| Item | Price |
|---|---|
| Croissant | ₹80 |
| Sourdough loaf | ₹250 |

## FAQ
### Do you deliver?
Yes, within 5 km for orders above ₹500. Delivery fee is ₹50.

## Policies
- All sales are final on baked goods
- We accept UPI, cards, and cash
```

See `sample-docs/` for full examples.

### Rules for good data

| Do | Don’t |
|---|---|
| One topic per heading section | Mix pricing + policies in one blob |
| Put exact prices, hours, and policies in the doc | Rely on the model to “know” the business |
| Use tables for menus/price lists | Paste messy OCR from screenshots without cleanup |
| Prefer `.md` you reviewed by hand | Upload raw PDFs with complex multi-column tables unreviewed |
| Re-upload the same filename when prices change | Leave stale docs and upload a second conflicting file |

### Updating data later

1. Edit the markdown
2. Upload again with the **same filename** for that tenant
3. Old chunks for that document are deleted and replaced automatically
4. No redeploy of the server is needed; active tenants pick up new chunks on the next message

### What the agent is allowed to say

- Answers come **only** from retrieved chunks for that tenant
- If something isn’t in the docs, the prompt tells the model to say it’s unsure — not to invent prices/stock
- Customer chat history is stored per tenant in `conversations` / `messages` (for context + admin debugging)
- Token usage is logged per tenant in `usage_log`

### Privacy / user data handling

- **Business docs** (menus, FAQs): uploaded by you; stored as files + embeddings scoped by `tenant_id`
- **Customer WhatsApp messages**: stored so the agent can keep short conversation context and so you can review chats in admin
- **Isolation**: every retrieval and conversation query is filtered by `tenant_id` — Tenant A never sees Tenant B’s docs or chats
- **Do not** put personal student/patient records, passwords, or unrelated PII into business docs
- **Do not** put API keys in uploaded markdown; keep secrets only in `.env`
- For production, restrict `/admin` (auth is not built yet — treat it as operator-only / private network)

---

## 6. Connect WhatsApp

1. In Meta Developer Console (or your BSP), set the webhook URL to:

   ```
   https://your-public-domain/webhook/whatsapp
   ```

   Locally, use a tunnel (e.g. ngrok): `https://xxxx.ngrok.io/webhook/whatsapp`

2. Set **Verify Token** to the same value as `WHATSAPP_VERIFY_TOKEN` in `.env`
3. Subscribe to message events
4. Put the business’s **Phone Number ID** into the tenant row (admin form field)
5. Ensure the tenant status is **active** and at least one document is uploaded

Flow when a customer messages:

1. Webhook receives the message + `phone_number_id`
2. App finds the tenant by that ID
3. Embeds the question → retrieves top chunks for that tenant only
4. Calls Gemini with the business-type system prompt + context
5. Sends the reply back on WhatsApp
6. Logs the message pair and token usage

---

## 7. Day-to-day operator checklist

| Task | Where |
|---|---|
| Add a new business | `/admin` → New Tenant |
| Upload / replace docs | Tenant page → Upload Documents |
| Go live | Tenant page → **Deploy (activate tenant)** |
| Debug a bad answer | Tenant page → open a conversation; also re-check the markdown |
| Pause a business | Set status to `paused` in DB (or add a pause control later) |
| Check server | `GET /health` |

---

## 8. Quick local smoke test (no WhatsApp)

1. `npm run migrate && npm run seed && npm run dev`
2. Open `/admin` — you should see sample tenants (if seeded)
3. Open a tenant → upload a custom `.md` or rely on seeded docs
4. Click **Deploy** if needed
5. For a full WhatsApp test, wire the webhook + tokens as in §6

---

## Status

See `progress.md` for current build status.
