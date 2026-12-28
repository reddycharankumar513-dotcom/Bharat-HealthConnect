# Bharat HealthConnect — Multi-Agent AI Registry (`AI_AGENT_REGISTRY.md`)

The orchestrator ([`server/src/ai/orchestrator.ts`](file:///d:/Projects/health%20care/server/src/ai/orchestrator.ts)) and registry ([`server/src/ai/agentRegistry.ts`](file:///d:/Projects/health%20care/server/src/ai/agentRegistry.ts)) now maintain **53 registered specialist agent definitions** (`24` core clinical/hospital agents `A`–`X` + `14` government hierarchy agents `G1`–`G14` + `15` advanced rural/public-health agents `R1`–`R15`):

- `R1` **Maternal Healthcare Coordination Agent (`AGENT_MATERNAL_CARE_COORDINATION`)**
- `R2` **Child Healthcare Coordination Agent (`AGENT_CHILD_CARE_COORDINATION`)**
- `R3` **Vaccination Reminder Agent (`AGENT_VACCINATION_REMINDER`)**
- `R4` **Community Health Worker Assistance Agent (`AGENT_CHW_ASSISTANCE`)**
- `R5` **Mobile Medical Unit Scheduling Agent (`AGENT_MMU_SCHEDULING`)**
- `R6` **Healthcare Route Optimization Agent (`AGENT_ROUTE_OPTIMIZATION`)**
- `R7` **Specialist Referral Coordination Agent (`AGENT_SPECIALIST_REFERRAL`)**
- `R8` **Telemedicine Assistance Agent (`AGENT_TELEMEDICINE_ASSISTANCE`)**
- `R9` **Healthcare Accessibility Analysis Agent (`AGENT_ACCESSIBILITY_ANALYSIS`)**
- `R10` **GIS Resource Planning Agent (`AGENT_GIS_RESOURCE_PLANNING`)**
- `R11` **Public Health Surveillance Agent (`AGENT_PUBLIC_HEALTH_SURVEILLANCE`)**
- `R12` **Health Trend Anomaly Detection Agent (`AGENT_TREND_ANOMALY_DETECTION`)**
- `R13` **Public Health Reporting Agent (`AGENT_PUBLIC_HEALTH_REPORTING`)**
- `R14` **Preventive Healthcare Information Agent (`AGENT_PREVENTIVE_HEALTH_INFO`)**
- `R15` **Clinical Safety and Data Governance Agent (`AGENT_CLINICAL_SAFETY_GOVERNANCE`)**

Every agent enforces defined `inputSchema`/`outputSchema`, `allowedRoles`, `timeoutMs` (`3000–5000ms`), and strict clinical safety policies prohibiting autonomous diagnosis, prescribing, emergency delays, or outbreak declaration.
