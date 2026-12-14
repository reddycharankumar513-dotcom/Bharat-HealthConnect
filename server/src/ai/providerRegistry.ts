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
  const anthropicSet = Boolean(process.env.ANTHROPIC_API_KEY);
  const groqSet = Boolean(process.env.GROQ_API_KEY);
  const searchSet = Boolean(process.env.SEARCH_API_KEY);
  const cvSet = Boolean(process.env.CLINICAL_VISION_MODEL_URL || process.env.MEDICAL_VISION_API_URL);
  const speechSet = Boolean(process.env.SPEECH_API_KEY || geminiSet || openAiSet || groqSet);
  const ttsSet = Boolean(process.env.TTS_API_KEY);
  const embedSet = Boolean(process.env.EMBEDDINGS_API_KEY || geminiSet || openAiSet || searchSet);
  const anyLlm = geminiSet || openAiSet || anthropicSet || groqSet;

  const primaryName = geminiSet
    ? 'Google Gemini API (Primary)'
    : openAiSet
      ? 'OpenAI API (Fallback)'
      : anthropicSet
        ? 'Anthropic Claude API (Fallback)'
        : groqSet
          ? 'Groq Inference API (Fallback)'
          : 'Internal Deterministic Clinical Router';

  return [
    {
      capability: 'GENERAL_CONVERSATION',
      providerName: primaryName,
      modelId: process.env.AI_GEMINI_MODEL || process.env.AI_CHAT_MODEL || (geminiSet ? 'gemini-2.5-flash' : 'bhc-clinical-router-v2'),
      envKeyName: 'GEMINI_API_KEY -> OPENAI_API_KEY / ANTHROPIC_API_KEY / GROQ_API_KEY',
      isConfigured: anyLlm,
      fallbackMode: 'Multi-provider fallback chain (Gemini -> OpenAI -> Anthropic -> Groq) with deterministic clinical router',
      timeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS || process.env.AI_CHAT_TIMEOUT_MS || 10000),
      maxTokens: Number(process.env.AI_CHAT_MAX_TOKENS || 1024),
    },
    {
      capability: 'STRUCTURED_EXTRACTION',
      providerName: anyLlm ? `${primaryName} (Structured JSON)` : 'Schema-Validated Rule Extractor',
      modelId: process.env.AI_EXTRACT_MODEL || (geminiSet ? 'gemini-2.5-flash' : 'bhc-intent-extractor-v2'),
      envKeyName: 'GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY / GROQ_API_KEY',
      isConfigured: anyLlm,
      fallbackMode: 'Deterministic clinical regex + intent classifier',
      timeoutMs: 6000,
      maxTokens: 512,
    },
    {
      capability: 'MEDICAL_REPORT',
      providerName: geminiSet ? 'Google Gemini Medical Report Assist' : 'Unit & Reference Range Verifier',
      modelId: process.env.AI_REPORT_MODEL || (geminiSet ? 'gemini-2.5-flash' : 'bhc-lab-range-guard-v2'),
      envKeyName: 'GEMINI_API_KEY (PHI kept on primary approved provider)',
      isConfigured: geminiSet,
      fallbackMode: 'Strict analyte/unit/reference-interval parser (never transfers PHI to unauthorized fallback providers)',
      timeoutMs: 8000,
      maxTokens: 1024,
    },
    {
      capability: 'EMBEDDINGS_RAG',
      providerName: searchSet ? 'SearchApi.io + Firestore Medical Knowledge' : embedSet ? 'Vector & Knowledge Retrieval' : 'Firestore Knowledge Source Filter',
      modelId: searchSet ? 'searchapi.io/google+icmr+who' : (process.env.AI_EMBEDDINGS_MODEL || 'bhc-knowledge-lookup-v1'),
      envKeyName: 'SEARCH_API_KEY / EMBEDDINGS_API_KEY',
      isConfigured: embedSet,
      fallbackMode: 'Sanitized WHO/ICMR/MoHFW web search grounding + indexed AIKnowledgeSource records',
      timeoutMs: 8000,
      maxTokens: 512,
    },
    {
      capability: 'SPEECH_RECOGNITION',
      providerName: speechSet ? 'Cloud Speech / Whisper / Gemini Audio' : 'Browser Web Speech API (Client-side)',
      modelId: groqSet ? 'whisper-large-v3' : 'bhc-multilingual-stt-v1',
      envKeyName: 'SPEECH_API_KEY / GROQ_API_KEY / GEMINI_API_KEY',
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
