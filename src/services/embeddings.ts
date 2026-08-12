import OpenAI from 'openai';
import { config } from '../config.js';

let openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openai) {
    if (!config.openaiApiKey) {
      throw new Error('OPENAI_API_KEY is required for embeddings');
    }
    openai = new OpenAI({ apiKey: config.openaiApiKey });
  }
  return openai;
}

export async function embedText(text: string): Promise<number[]> {
  const client = getOpenAI();
  const response = await client.embeddings.create({
    model: config.embeddingModel,
    input: text,
    dimensions: 1536,
  });
  return response.data[0].embedding;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const client = getOpenAI();
  const response = await client.embeddings.create({
    model: config.embeddingModel,
    input: texts,
    dimensions: 1536,
  });
  return response.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}
