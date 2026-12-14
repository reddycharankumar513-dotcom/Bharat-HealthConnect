export type ModelCapability =
  | 'GENERAL_CONVERSATION'
  | 'STRUCTURED_EXTRACTION'
  | 'MEDICAL_REPORT'
  | 'EMBEDDINGS_RAG'
  | 'SPEECH_RECOGNITION'
  | 'TEXT_TO_SPEECH'
  | 'VALIDATED_CV';

export interface ProviderCapabilityStatus {
  capability: ModelCapability;
  providerName: string;
  modelId: string;
  envKeyName: string;
  isConfigured: boolean;
  fallbackMode: string;
  timeoutMs: number;
  maxTokens: number;
}

export function getModelConfigurations(): ProviderCapabilityStatus[] {
  const geminiSet = Boolean(process.env.GEMINI_API_KEY);
  const openAiSet = Boolean(process.env.OPENAI_API_KEY);
  const cvSet = Boolean(process.env.CLINICAL_VISION_MODEL_URL);
  const speechSet = Boolean(process.env.SPEECH_API_KEY || process.env.GEMINI_API_KEY);
  const ttsSet = Boolean(process.env.TTS_API_KEY);
  const embedSet = Boolean(process.env.EMBEDDINGS_API_KEY || geminiSet || openAiSet);

  return [
    {
      capability: 'GENERAL_CONVERSATION',
      providerName: geminiSet ? 'Google Gemini API' : openAiSet ? 'OpenAI API' : 'Internal Deterministic Clinical Router',
      modelId: process.env.AI_CHAT_MODEL || (geminiSet ? 'gemini-2.5-flash' : 'bhc-clinical-router-v2'),
      envKeyName: 'GEMINI_API_KEY / OPENAI_API_KEY',
      isConfigured: geminiSet || openAiSet,
      fallbackMode: 'Deterministic healthcare navigation & knowledge-grounded synthesis',
      timeoutMs: Number(process.env.AI_CHAT_TIMEOUT_MS || 8000),
      maxTokens: Number(process.env.AI_CHAT_MAX_TOKENS || 1024),
    },
    {
      capability: 'STRUCTURED_EXTRACTION',
      providerName: geminiSet ? 'Google Gemini Structured JSON' : 'Schema-Validated Rule Extractor',
      modelId: process.env.AI_EXTRACT_MODEL || 'bhc-intent-extractor-v2',
      envKeyName: 'GEMINI_API_KEY / OPENAI_API_KEY',
      isConfigured: geminiSet || openAiSet,
      fallbackMode: 'Deterministic clinical regex + intent classifier',
      timeoutMs: 5000,
      maxTokens: 512,
    },
    {
      capability: 'MEDICAL_REPORT',
      providerName: geminiSet ? 'Medical Report LLM Assist' : 'Unit & Reference Range Verifier',
      modelId: process.env.AI_REPORT_MODEL || 'bhc-lab-range-guard-v2',
      envKeyName: 'GEMINI_API_KEY',
      isConfigured: geminiSet,
      fallbackMode: 'Strict analyte/unit/reference-interval parser (never extrapolates missing units)',
      timeoutMs: 8000,
      maxTokens: 1024,
    },
    {
      capability: 'EMBEDDINGS_RAG',
      providerName: embedSet ? 'Vector Embeddings Provider' : 'Firestore Knowledge Source Filter',
      modelId: process.env.AI_EMBEDDINGS_MODEL || 'bhc-knowledge-lookup-v1',
      envKeyName: 'EMBEDDINGS_API_KEY',
      isConfigured: embedSet,
      fallbackMode: 'Indexed category & keyword matching on curated AIKnowledgeSource records',
      timeoutMs: 4000,
      maxTokens: 256,
    },
    {
      capability: 'SPEECH_RECOGNITION',
      providerName: speechSet ? 'Cloud Speech-to-Text' : 'Browser Web Speech API (Client-side)',
      modelId: 'bhc-multilingual-stt-v1',
      envKeyName: 'SPEECH_API_KEY',
      isConfigured: speechSet,
      fallbackMode: 'Client-side SpeechRecognition transcript passed via secure API',
      timeoutMs: 6000,
      maxTokens: 512,
    },
    {
      capability: 'TEXT_TO_SPEECH',
      providerName: ttsSet ? 'Cloud Neural TTS' : 'Browser SpeechSynthesis Fallback',
      modelId: 'bhc-multilingual-tts-v1',
      envKeyName: 'TTS_API_KEY',
      isConfigured: ttsSet,
      fallbackMode: 'Browser-native speechSynthesis fallback when user toggles voice playback',
      timeoutMs: 6000,
      maxTokens: 256,
    },
    {
      capability: 'VALIDATED_CV',
      providerName: cvSet ? 'Approved Clinical Vision Endpoint' : 'DISABLED (Clinician Review Queue Only)',
      modelId: cvSet ? 'configured-clinical-cv-v1' : 'UNCONFIGURED_DIAGNOSIS_BLOCKED',
      envKeyName: 'CLINICAL_VISION_MODEL_URL',
      isConfigured: cvSet,
      fallbackMode: 'Secure private image upload + image quality checks + clinician review queue (zero unvalidated diagnosis)',
      timeoutMs: 12000,
      maxTokens: 512,
    },
  ];
}
