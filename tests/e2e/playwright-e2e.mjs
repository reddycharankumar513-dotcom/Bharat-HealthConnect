import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const serverEntry = path.join(rootDir, 'server', 'dist', 'index.js');

if (!fs.existsSync(distDir) || !fs.existsSync(serverEntry)) {
  console.error('Missing dist/ or server/dist/index.js. Run `npm run build && npm --prefix server run build` first.');
  process.exit(1);
}

process.env.NODE_ENV = 'test';
delete process.env.VERCEL;

const serverMod = require(serverEntry);
const backendApp = serverMod.default || serverMod;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

async function startIsolatedServers() {
  const apiServer = http.createServer(backendApp);
  await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
  const apiPort = apiServer.address().port;

  // Serve built Vite SPA and proxy /api/* to isolated Express backend
  const webServer = http.createServer(async (req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = { ...req.headers };
      delete headers.host;
      try {
        const upstream = await fetch(`http://127.0.0.1:${apiPort}${reqUrl}`, {
          method: req.method,
          headers,
          body: ['GET', 'HEAD'].includes(req.method || 'GET') ? undefined : body,
        });
        const outBuf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, Object.fromEntries(upstream.headers.entries()));
        res.end(outBuf);
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: String(err) }));
      }
      return;
    }

    const cleanPath = reqUrl.split('?')[0];
    let filePath = path.join(distDir, cleanPath === '/' ? 'index.html' : cleanPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => webServer.listen(0, '127.0.0.1', resolve));
  const webPort = webServer.address().port;
  return {
    apiServer,
    webServer,
    baseUrl: `http://127.0.0.1:${webPort}`,
  };
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function main() {
  const { apiServer, webServer, baseUrl } = await startIsolatedServers();
  const browser = await launchBrowser();

  try {
    console.log(`Playwright E2E running against isolated server: ${baseUrl}`);
    const context = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const page = await context.newPage();

    // 1. Login flow as seeded Patient in browser UI
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"], input[type="email"]', 'patient@bharathealth.in');
    await page.fill('input[type="password"]', 'Demo@1234');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/patient', { timeout: 15000 });

    // 2. Onboarding wizard shown on first login & can be closed/replayed
    const dialogVisible = await page.locator('[role="dialog"]').isVisible().catch(() => false);
    if (dialogVisible) {
      await page.click('[aria-label="Close Onboarding Guide"]');
    }
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('bhc:open-onboarding')));
    await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
    await page.click('[aria-label="Close Onboarding Guide"]');

    // 3. Language switching (en -> hi -> te -> en) & persistence across reload
    await page.evaluate(() => localStorage.setItem('bhc_language', 'hi'));
    await page.reload({ waitUntil: 'networkidle' });
    const hiText = await page.textContent('body');
    assert.ok(hiText && /[\u0900-\u097F]/.test(hiText), 'Expected Devanagari Hindi UI text after language switch');

    await page.evaluate(() => localStorage.setItem('bhc_language', 'te'));
    await page.reload({ waitUntil: 'networkidle' });
    const teText = await page.textContent('body');
    assert.ok(teText && /[\u0C00-\u0C7F]/.test(teText), 'Expected Telugu UI text after language switch');

    await page.evaluate(() => localStorage.setItem('bhc_language', 'en'));
    await page.reload({ waitUntil: 'networkidle' });

    // 4. 360px Mobile responsiveness audit across all critical routes
    const routes = [
      '/',
      '/login',
      '/hospitals',
      '/doctors',
      '/emergency',
      '/verify',
      '/patient',
      '/patient/appointments',
      '/patient/records',
      '/patient/report-analyzer',
      '/assistant',
    ];
    for (const r of routes) {
      await page.goto(`${baseUrl}${r}`, { waitUntil: 'networkidle' });
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      assert.ok(
        metrics.scrollWidth <= metrics.innerWidth,
        `360px horizontal overflow on ${r}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
      );
      console.log(`✔ 360px OK: ${r} (${metrics.scrollWidth}px / ${metrics.innerWidth}px)`);
    }

    // 5. Verify patient records page renders Appointments & Dispensed Medicines tabs + Rural Mode toggle
    await page.goto(`${baseUrl}/patient`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Simplified Rural Mode', { timeout: 10000 });
    await page.click('text=Simplified Rural Mode');
    await page.waitForSelector('text=Book Doctor', { timeout: 5000 });
    const ruralOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(ruralOverflow, false, '360px horizontal overflow in Simplified Rural Mode');
    await page.click('text=Full Health Dashboard');

    await page.goto(`${baseUrl}/patient/records`, { waitUntil: 'networkidle' });
    const recBody = await page.textContent('body');
    assert.ok(recBody && recBody.includes('Appointments') && recBody.includes('Dispensed Medicines') && recBody.includes('HL7 FHIR R4 Exchange'));

    // 5b. Verify Category-Based Appointment Directory, AI Category Recommendation, 7-Step Wizard & Dependent Reset on Mobile/360px
    await page.goto(`${baseUrl}/doctors`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Dermatology', { timeout: 10000 });
    const catOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(catOverflow, false, '360px horizontal overflow on /doctors category dashboard');

    // Open 7-step booking modal via "Book Appointment" CTA, walk Step 1 -> Step 2 -> Back -> verify state reset
    await page.click('text=Book Appointment >> nth=0');
    await page.locator('[role="dialog"] button:has-text("Dermatology")').waitFor({ timeout: 8000 });
    await page.locator('[role="dialog"] button:has-text("Dermatology")').click();
    await page.locator('[role="dialog"]').getByText('Apollo Health City').waitFor({ timeout: 8000 });
    await page.locator('[role="dialog"] button:has-text("Back")').click();
    await page.locator('[role="dialog"] button:has-text("Cardiology")').waitFor({ timeout: 8000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role="dialog"]', { state: 'detached', timeout: 5000 }).catch(() => {});

    // 6. Verify admin verification tracker & faculty workbench as Central Admin
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"], input[type="email"]', 'admin@bharathealth.in');
    await page.fill('input[type="password"]', 'Demo@1234');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/admin', { timeout: 15000 });
    await page.waitForSelector('text=42 Available Marks', { timeout: 10000 });
    const adminBody = await page.textContent('body');
    assert.ok(adminBody && adminBody.includes('Phase-2 Verification') && adminBody.includes('42 Available Marks'));

    await page.goto(`${baseUrl}/admin/ai-insights`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Question 1 of 30', { timeout: 10000 });
    const aiBody = await page.textContent('body');
    assert.ok(aiBody && aiBody.includes('Question 1 of 30') && aiBody.includes('Export PDF'));

    await page.goto(`${baseUrl}/admin/audit`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Export CSV', { timeout: 10000 });
    const auditBody = await page.textContent('body');
    assert.ok(auditBody && auditBody.includes('Total Events') && auditBody.includes('Export CSV'));

    // 6b. Verify Lab Technician /samples & /technician View & Download Report actions + 360px layout
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"], input[type="email"]', 'tech@bharathealth.in');
    await page.fill('input[type="password"]', 'Demo@1234');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/laboratory/samples', { timeout: 15000 });
    await page.waitForSelector('text=View Report', { timeout: 10000 });
    const samplesBody = await page.textContent('body');
    assert.ok(samplesBody && samplesBody.includes('View Report') && samplesBody.includes('Download Report'));
    const samplesMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      samplesMetrics.scrollWidth <= samplesMetrics.innerWidth,
      `360px horizontal overflow on /laboratory/samples: ${samplesMetrics.scrollWidth} > ${samplesMetrics.innerWidth}`
    );

    await page.goto(`${baseUrl}/laboratory/technician`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=View Report', { timeout: 10000 });
    const techBody = await page.textContent('body');
    assert.ok(techBody && techBody.includes('View Report') && techBody.includes('Download Report'));
    const techMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      techMetrics.scrollWidth <= techMetrics.innerWidth,
      `360px horizontal overflow on /laboratory/technician: ${techMetrics.scrollWidth} > ${techMetrics.innerWidth}`
    );

    // 6c. Verify Doctor Dashboard FHIR Import & Consent tab at multiple viewports + Patient Rural Mode toggle
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="text"], input[type="email"]', 'doctor@bharathealth.in');
    await page.fill('input[type="password"]', 'Demo@1234');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/doctor', { timeout: 15000 });
    if (await page.locator('[aria-label="Close Onboarding Guide"]').isVisible().catch(() => false)) {
      await page.click('[aria-label="Close Onboarding Guide"]');
    }
    await page.waitForSelector('text=FHIR Import & Consent', { timeout: 10000 });
    await page.click('text=FHIR Import & Consent');
    await page.waitForSelector('text=Request Consent', { timeout: 10000 });

    for (const width of [360, 375, 390, 414, 768]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflow, false, `Horizontal overflow on /doctor at ${width}px`);
    }
    await page.setViewportSize({ width: 360, height: 780 });

    // 7. Verify R1/R3/R4 security & FHIR HTTP E2E guarantees against isolated server
    const patLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'patient@bharathealth.in', password: 'Demo@1234' }),
    });
    const patJson = await patLogin.json();
    assert.equal(patLogin.status, 200);

    // Wrong-role access -> HTTP 403
    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${patJson.token}` },
    });
    assert.equal(forbiddenAdmin.status, 403);

    // FHIR Bundle export + duplicate-safe import
    const fhirExp = await fetch(`${baseUrl}/api/v1/fhir/patient/${patJson.user.id}`, {
      headers: { Authorization: `Bearer ${patJson.token}` },
    });
    assert.equal(fhirExp.status, 200);
    const fhirExpJson = await fhirExp.json();
    assert.equal(fhirExpJson.fhirBundle.resourceType, 'Bundle');
    const fhirImp = await fetch(`${baseUrl}/api/v1/fhir/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patJson.token}` },
      body: JSON.stringify({ fhirBundle: fhirExpJson.fhirBundle }),
    });
    assert.ok([200, 201].includes(fhirImp.status), `Expected 200 or 201, got ${fhirImp.status}`);
    const fhirImpJson = await fhirImp.json();
    assert.ok(typeof fhirImpJson.importedCount === 'number');
    // Second import of identical bundle must skip all duplicates (importedCount === 0)
    const fhirImpDup = await fetch(`${baseUrl}/api/v1/fhir/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patJson.token}` },
      body: JSON.stringify({ fhirBundle: fhirExpJson.fhirBundle }),
    });
    assert.ok([200, 201].includes(fhirImpDup.status));
    const fhirImpDupJson = await fhirImpDup.json();
    assert.equal(fhirImpDupJson.importedCount, 0);

    console.log('✔ All Playwright E2E checks passed cleanly.');
  } finally {
    await browser.close();
    webServer.closeAllConnections?.();
    webServer.close();
    apiServer.closeAllConnections?.();
    apiServer.close();
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error('Playwright E2E failed:', err);
  process.exit(1);
});
