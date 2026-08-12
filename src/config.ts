import 'dotenv/config';

function requireEnv(name: string, optional = false): string {
  const value = process.env[name];
  if (!value && !optional) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? '';
}

export const config = {
  port: parseInt(process.env.PORT ?? '3000', 10),
  databaseUrl: requireEnv('DATABASE_URL', true),
  geminiApiKey: requireEnv('GEMINI_API_KEY', true),
  openaiApiKey: requireEnv('OPENAI_API_KEY', true),
  whatsappToken: requireEnv('WHATSAPP_TOKEN', true),
  whatsappVerifyToken: requireEnv('WHATSAPP_VERIFY_TOKEN', true),
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-3.6-flash',
  embeddingModel: process.env.EMBEDDING_MODEL ?? 'text-embedding-3-small',
  uploadsDir: process.env.UPLOADS_DIR ?? 'uploads',
};

export type BusinessType =
  | 'retail_shop'
  | 'school'
  | 'clinic_or_salon'
  | 'restaurant';

export interface Tenant {
  id: string;
  business_name: string;
  business_type: BusinessType;
  whatsapp_phone_number_id: string;
  system_prompt_override: string | null;
  status: 'active' | 'paused' | 'onboarding';
  created_at: Date;
}
