import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(__filename), '..');
const distEntry = path.join(rootDir, 'dist', 'index.js');

if (!fs.existsSync(distEntry)) {
  console.error('server/dist/index.js not found. Build server first.');
  process.exit(1);
}

process.env.NODE_ENV = 'test';
delete process.env.VERCEL;

const mod = require(distEntry);
const app = mod.default || mod;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 100) / 100;
}

async function benchEndpoint(baseUrl, name, pathStr, iterations = 30, headers = {}) {
  const latencies = [];
  let errors = 0;

  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    try {
      const resp = await fetch(`${baseUrl}${pathStr}`, { headers });
      await resp.arrayBuffer();
      if (!resp.ok) errors++;
    } catch {
      errors++;
    }
    latencies.push(performance.now() - t0);
  }

  latencies.sort((a, b) => a - b);
  const avg = Math.round((latencies.reduce((s, x) => s + x, 0) / latencies.length) * 100) / 100;
  return {
    name,
    path: pathStr,
    iterations,
    avgMs: avg,
    medianMs: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    maxMs: Math.round(latencies[latencies.length - 1] * 100) / 100,
    errorRatePct: Math.round((errors / iterations) * 1000) / 10,
  };
}

async function main() {
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Sign in once to benchmark authenticated endpoints honestly
    const loginResp = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'patient@bharathealth.in', password: 'Demo@1234' }),
    });
    const loginJson = await loginResp.json();
    const authHeaders = loginJson.token ? { Authorization: `Bearer ${loginJson.token}` } : {};

    const results = [
      await benchEndpoint(baseUrl, 'Health Check', '/api/health', 30),
      await benchEndpoint(baseUrl, 'Hospital Discovery (Maps)', '/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL', 30),
      await benchEndpoint(baseUrl, 'Doctor Catalog (/api/v1)', '/api/v1/appointments/doctors', 30),
      await benchEndpoint(baseUrl, 'Pharmacy Inventory (/api/v1)', '/api/v1/pharmacy/inventory', 30),
      await benchEndpoint(baseUrl, 'Lab Test Catalog (/api/v1)', '/api/v1/labs/tests', 30),
      await benchEndpoint(baseUrl, 'Patient Appointments (/api/v1)', '/api/v1/appointments', 30, authHeaders),
      await benchEndpoint(baseUrl, 'Unified Patient PHR (/api/v1)', `/api/v1/patients/${loginJson.user?.id || 'me'}/records`, 30, authHeaders),
      await benchEndpoint(baseUrl, 'AI Agents Registry', '/api/ai/agents', 30, authHeaders),
    ];

    const allWithinSla = results.every((r) => r.p95Ms < 500 && r.errorRatePct === 0);
    console.table(results);

    const md = `# Bharat HealthConnect — Measured API Performance Report (\`PERFORMANCE_REPORT.md\`)

**Measured At:** ${new Date().toISOString()}  
**Methodology:** Direct in-process HTTP benchmark against compiled Express server (\`server/dist/index.js\`, 30 requests per endpoint, \`server/scripts/benchmark.mjs\`)  
**SLA Target (NFR):** P95 API Response Time < 500 ms (\`allWithinSla = ${allWithinSla}\`)

---

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
${results.map((r) => `| ${r.name} | \`${r.path}\` | ${r.iterations} | ${r.avgMs} | ${r.medianMs} | ${r.p95Ms} | ${r.maxMs} | ${r.errorRatePct}% |`).join('\n')}

---

## Frontend Bundle & Rendering Notes
- Route splitting applied with \`React.lazy\` on heavy 3D canvases (\`ExperienceDemoPage\`, \`HospitalBedDashboard\`, \`FinancialManagementDashboard\`, \`MultiAgentAssistantPage\`).
- Low-bandwidth & Reduced-Motion modes toggle 3D animations off cleanly on constrained devices.
- **Disclosure:** Live Chromium Lighthouse execution was not run in this environment because Chromium/Playwright is not installed on the build host; table values above are empirical Node HTTP API measurements from \`npm run test:performance\`.
`;

    fs.writeFileSync(path.resolve(rootDir, '..', 'PERFORMANCE_REPORT.md'), md, 'utf-8');
    console.log('Wrote PERFORMANCE_REPORT.md cleanly.');
  } finally {
    srv.closeAllConnections?.();
    srv.close();
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
