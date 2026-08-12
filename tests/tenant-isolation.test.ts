import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTenantFilters } from '../src/lib/tenant-filter-check.js';
import { chunkByMarkdownHeadings } from '../src/services/ingestion.js';
import { buildSystemPrompt } from '../src/prompts/templates.js';

test('tenant filter check — no violations in service queries', async () => {
  const violations = await checkTenantFilters();
  assert.equal(
    violations.length,
    0,
    `Queries missing tenant_id filter:\n${violations.map((v) => `  ${v.file}:${v.line} (${v.table})`).join('\n')}`,
  );
});

test('chunkByMarkdownHeadings splits on headings', () => {
  const md = `# Shop

## Hours
Mon-Fri 9-5

## Pricing
| Item | Price |
| Bread | 50 |
`;
  const chunks = chunkByMarkdownHeadings(md);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.some((c) => c.content.includes('Hours')));
  assert.ok(chunks.some((c) => c.content.includes('Pricing')));
});

test('buildSystemPrompt uses business type template', () => {
  const prompt = buildSystemPrompt('school', 'Test School', 'Some context');
  assert.ok(prompt.includes('Test School'));
  assert.ok(prompt.includes('Some context'));
  assert.ok(prompt.includes('admissions'));
});

test('buildSystemPrompt respects override', () => {
  const override = 'Custom prompt for {business_name}. Context: {retrieved_context}';
  const prompt = buildSystemPrompt('school', 'Test School', 'ctx', override);
  assert.ok(prompt.includes('Custom prompt'));
  assert.ok(!prompt.includes('admissions'));
});

test('buildSystemPrompt includes shared rules', () => {
  const prompt = buildSystemPrompt('retail_shop', 'Shop', 'ctx');
  assert.ok(prompt.includes('Never make up information'));
});
