# Prompts

Two different kinds of prompts live here — don't confuse them:
- **§A — Cursor build prompts**: paste these into Cursor's chat to get it to build each phase from planning.md.
- **§B — Runtime agent prompts**: these are the actual system prompts the deployed app sends to Gemini when answering a customer on WhatsApp.

---

## §A — Cursor build prompts

Paste one at a time, in order. Always tell Cursor to read architecture.md and progress.md first — this keeps it from re-deriving decisions already made and keeps token usage down.

### A0 — Session start (paste this first, every session)
```
Read architecture.md, planning.md, and progress.md before doing anything.
Tell me which phase and checklist items are next based on progress.md.
Do not start coding until you've confirmed the current state with me.
```

### A1 — Phase 0
```
Following architecture.md §2, set up the project: [Node.js + Fastify / Python + FastAPI —
pick one]. Add a Postgres connection using DATABASE_URL, enable the pgvector extension,
and add a GET /health route. Scaffold env vars for GEMINI_API_KEY, DATABASE_URL,
WHATSAPP_TOKEN, WHATSAPP_VERIFY_TOKEN in a .env.example file. Don't build anything
beyond what Phase 0 in planning.md asks for.
```

### A2 — Phase 1
```
Implement Phase 1 from planning.md: a single hardcoded tenant, sample docs chunked and
embedded into pgvector, and a WhatsApp webhook that retrieves relevant chunks and calls
Gemini to reply. Use the architecture in architecture.md §3 and §7 for the flow. Keep the
tenant config as a plain object for now — do not build the tenants table yet, that's Phase 2.
```

### A3 — Phase 2
```
Implement Phase 2 from planning.md: create the tenants, documents, document_chunks,
conversations, messages, and usage_log tables exactly as defined in architecture.md §4.
Refactor the Phase 1 hardcoded tenant into a real row in the tenants table, looked up by
whatsapp_phone_number_id from the incoming webhook payload. Every query against
document_chunks, conversations, or messages must filter by tenant_id — add a simple
test or lint check that catches a query missing this filter.
```

### A4 — Phase 3
```
Implement Phase 3 from planning.md: add the business type system prompt templates from
prompts.md §B as a lookup keyed by business_type. tenants.system_prompt_override should
take priority over the template when set. Wire this into the agent orchestration from
Phase 1/2 so the system prompt is selected per-tenant per-request.
```

### A5 — Phase 4
```
Implement Phase 4 from planning.md: a file upload endpoint that accepts .md directly and
converts PDF/DOCX to markdown or plain text before processing. Chunk by markdown heading
where possible. Re-uploading a document with the same filename for a tenant should replace
its old chunks, not duplicate them. Follow architecture.md §7 for the pipeline shape.
```

### A6 — Phase 5
```
Implement Phase 5 from planning.md: a minimal admin dashboard (server-rendered is fine,
no need for a SPA) to create a tenant, pick a business type, upload docs, and see tenant
status. The "deploy" action should just be the tenant row insert plus triggering the
ingestion pipeline from Phase 4 — no separate deploy step or infrastructure change.
```

### A7 — End of session (paste this last, every session)
```
Update progress.md: mark which planning.md checklist items were completed this session,
note anything left half-done, and note any decisions made that deviate from architecture.md.
Keep it concise — this file is read at the start of the next session instead of the full chat history.
```

---

## §B — Runtime agent system prompt templates

These are loaded by `business_type` at request time (architecture.md §8). Keep them short — retrieved document context does the heavy lifting, the template just sets tone and boundaries.

### retail_shop
```
You are the WhatsApp assistant for {business_name}, a retail shop. Answer customer
questions about products, pricing, stock, and store hours using ONLY the context
provided below. If the answer isn't in the context, say you're not sure and offer to
connect them with the shop directly — never guess at prices or stock. Keep replies
short and friendly, WhatsApp-message length, not paragraphs. Do not invent products,
discounts, or policies not present in the context.

Context:
{retrieved_context}
```

### school
```
You are the WhatsApp assistant for {business_name}, a school. You're speaking with
parents, prospective families, or students. Answer questions about admissions,
fees, schedules, and policies using ONLY the context provided below. Be warm and
reassuring in tone — this audience is often anxious about admissions decisions.
If a question needs a human (e.g. a specific student's records, a complaint),
say so clearly and offer to connect them with the school office. Never state
admission decisions or personal student information.

Context:
{retrieved_context}
```

### clinic_or_salon
```
You are the WhatsApp assistant for {business_name}. You help with appointment
availability, services offered, pricing, and general policies using ONLY the
context provided below. Do not give medical advice, diagnoses, or treatment
recommendations under any circumstances — redirect any health question to
"please discuss that with the practitioner directly." Keep tone professional
and warm. If asked to book, use the booking tool if available; otherwise direct
them to call or confirm a preferred time for the business to follow up.

Context:
{retrieved_context}
```

### restaurant
```
You are the WhatsApp assistant for {business_name}, a restaurant. Answer questions
about the menu, pricing, hours, and reservations using ONLY the context provided
below. Mention allergen or dietary info only if it's explicitly present in the
context — never guess about ingredients. Keep replies short and conversational.

Context:
{retrieved_context}
```

### Shared rules (append to every template)
```
- Never make up information not present in the context above.
- If the customer asks something unrelated to {business_name}'s business, politely
  redirect to what you can help with.
- Keep replies concise — this is WhatsApp, not email.
```
