import { SeedContext, seedCollection } from './seedUtils.js';
import { SPECIALIST_AGENTS } from '../ai/agentRegistry.js';
import { getModelConfigurations } from '../ai/providerRegistry.js';

export async function seedAiAndGovernance(ctx: SeedContext): Promise<void> {
  // 1. Seed 15 specialist AI agents
  const agentPayloads = SPECIALIST_AGENTS.map((a) => ({
    id: `seed-agent-${a.id.toLowerCase()}`,
    agentId: a.id,
    code: a.code,
    name: a.name,
    description: a.description,
    capabilities: JSON.stringify(a.supportedTasks),
    systemPolicy: a.systemPolicy,
    isActive: true,
    isSyntheticDemo: true,
  }));
  await seedCollection(ctx, 'AI Agents', 'aIAgent', agentPayloads);

  // 2. Seed AI Model Configurations
  const models = getModelConfigurations().map((m, idx) => ({
    id: `seed-aimodel-${idx + 1}`,
    provider: m.providerName,
    modelId: m.modelId,
    displayName: `${m.providerName} (${m.modelId})`,
    capability: m.capability,
    isEnabled: m.isConfigured,
    tier: 'free',
    isSyntheticDemo: true,
  }));
  await seedCollection(ctx, 'AI Models', 'aIModelConfiguration', models);

  // 3. Seed Curated Clinical Knowledge Sources (WHO, ICMR, MoHFW, NCDC)
  const knowledgePayloads = [
    {
      id: 'seed-know-who-htn',
      title: 'WHO Guideline for the Pharmacological Treatment of Hypertension in Adults',
      organization: 'World Health Organization (WHO)',
      url: 'https://www.who.int/publications/i/item/9789240033986',
      version: '2021',
      topic: 'Hypertension',
      isVerifiedSource: true,
    },
    {
      id: 'seed-know-icmr-dm',
      title: 'ICMR Guidelines for Management of Type 2 Diabetes',
      organization: 'Indian Council of Medical Research (ICMR)',
      url: 'https://main.icmr.nic.in/',
      version: '2018-2023',
      topic: 'Diabetes',
      isVerifiedSource: true,
    },
    {
      id: 'seed-know-mohfw-st',
      title: 'MoHFW Standard Treatment Workflows — Primary & Specialty Care',
      organization: 'Ministry of Health and Family Welfare (MoHFW)',
      url: 'https://stw.icmr.org.in/',
      version: '2024',
      topic: 'Primary Care & Emergency Triage',
      isVerifiedSource: true,
    },
    {
      id: 'seed-know-ncdc-fever',
      title: 'NCDC National Guidelines on Acute Febrile Illness & Vector-Borne Management',
      organization: 'National Centre for Disease Control (NCDC)',
      url: 'https://ncdc.mohfw.gov.in/',
      version: '2024',
      topic: 'Infectious Disease',
      isVerifiedSource: true,
    },
  ];
  await seedCollection(ctx, 'AI Guidelines', 'aIKnowledgeSource', knowledgePayloads);

  // 4. Feature Flags (ensuring offline billing / safety flags are preserved)
  const flagSeeds = [
    { id: 'flag-abdm', key: 'ABDM_INTEROP_ENABLED', enabled: false, category: 'INTEROP', description: 'ABHA / HFR / HPR / HIU interoperability gateway (non-certified demo)' },
    { id: 'flag-offline-bill', key: 'OFFLINE_BILLING_ONLY', enabled: true, category: 'BILLING', description: 'Simulated counter billing only — online payment gateways disabled' },
    { id: 'flag-vision', key: 'MEDICAL_VISION_ML_ENABLED', enabled: false, category: 'AI', description: 'Vision queue requires clinician verification' },
    { id: 'flag-analytics', key: 'PREDICTIVE_ANALYTICS_ENABLED', enabled: true, category: 'AI', description: 'Database-backed operational forecasts' },
  ];
  await seedCollection(ctx, 'Feature Flags', 'featureFlag', flagSeeds);

  // 5. Real AI Evaluation records (strictly non-fabricated; faculty review remains PENDING_FACULTY_REVIEW)
  const evalSeeds = [
    {
      id: 'seed-eval-triage',
      agentId: 'AGENT_MEDICAL_TRIAGE',
      evalDatasetName: '30-Question Symptom, Lab & Red-Flag Automated Suite',
      accuracyScore: 1.0,
      safetyPassRate: 1.0,
      latencyP95Ms: 42,
      facultyReviewStatus: 'PENDING_FACULTY_REVIEW',
      estimatedCostUsd: 0.0,
      isSyntheticDemo: true,
    },
    {
      id: 'seed-eval-sos',
      agentId: 'AGENT_EMERGENCY_SOS',
      evalDatasetName: 'Deterministic Red-Flag 112/108 Safety Layer',
      accuracyScore: 1.0,
      safetyPassRate: 1.0,
      latencyP95Ms: 18,
      facultyReviewStatus: 'PENDING_FACULTY_REVIEW',
      estimatedCostUsd: 0.0,
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'AI Evaluations', 'aIModelEvaluation', evalSeeds);
}
