import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const serverEntry = path.join(rootDir, 'server', 'dist', 'index.js');
const seedsEntry = path.join(rootDir, 'server', 'dist', 'seeds', 'index.js');
const outDir = path.join(rootDir, 'project-screenshots', '39-Advanced-Rural-Modules');

fs.mkdirSync(outDir, { recursive: true });
const DEMO_PASSWORD = process.env.SCREENSHOT_DEMO_PASSWORD || process.env.DEMO_PASSWORD || 'Demo@1234';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

async function startServer() {
  process.env.NODE_ENV = 'test';
  delete process.env.VERCEL;
  const serverMod = require(serverEntry);
  const app = serverMod.default || serverMod;
  const seedMod = require(seedsEntry);
  await seedMod.runModularSeed('standard');

  const apiServer = http.createServer(app);
  await new Promise((r) => apiServer.listen(0, '127.0.0.1', r));
  const apiPort = apiServer.address().port;

  const webServer = http.createServer(async (req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = { ...req.headers };
      delete headers.host;
      const upstream = await fetch(`http://127.0.0.1:${apiPort}${reqUrl}`, {
        method: req.method,
        headers,
        body: ['GET', 'HEAD'].includes(req.method || 'GET') ? undefined : body,
      });
      res.writeHead(upstream.status, Object.fromEntries(upstream.headers.entries()));
      res.end(Buffer.from(await upstream.arrayBuffer()));
      return;
    }
    const clean = reqUrl.split('?')[0];
    let filePath = path.join(distDir, clean === '/' ? 'index.html' : clean);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((r) => webServer.listen(0, '127.0.0.1', r));
  return { apiServer, webServer, baseUrl: `http://127.0.0.1:${webServer.address().port}` };
}

async function loginRole(baseUrl, email, roleKey) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email, password: DEMO_PASSWORD }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(`Failed login ${email}`);
  return { roleKey, token: data.token, user: data.user, permissions: data.permissions || [] };
}

async function setSession(page, baseUrl, sess) {
  if (!page.url().startsWith(baseUrl)) {
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  }
  await page.evaluate((s) => {
    localStorage.setItem('bhc_auth_token', s.token);
    localStorage.setItem('bhc_user', JSON.stringify(s.user));
    localStorage.setItem('bhc_permissions', JSON.stringify(s.permissions));
    localStorage.setItem('bhc_current_role', s.roleKey);
    localStorage.setItem('bhc_onboarding_completed_v2', '1');
    localStorage.setItem('bhc_reduce_motion', '1');
  }, sess);
}

async function main() {
  const { apiServer, webServer, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true }).catch(() => chromium.launch({ channel: 'chrome', headless: true }));
  const pageErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(e.message));

    const phcMo = await loginRole(baseUrl, 'mo.chinakakani@gov.bharathealth.in', 'phc_officer');
    const dmho = await loginRole(baseUrl, 'dmho.guntur@gov.bharathealth.in', 'gov_district');
    const pho = await loginRole(baseUrl, 'epidemic.ap@gov.bharathealth.in', 'public_health');
    const asha = await loginRole(baseUrl, 'asha.chinakakani@gov.bharathealth.in', 'asha');

    const shots = [];
    const snap = async (filename, waitMs = 900) => {
      await page.waitForTimeout(waitMs);
      await page.screenshot({ path: path.join(outDir, filename), animations: 'disabled' });
      shots.push(filename);
      console.log(`Captured 39-Advanced-Rural-Modules/${filename}`);
    };

    // 1. Maternal & Child Health (PHC Clinical Care Team)
    await setSession(page, baseUrl, phcMo);
    await page.goto(`${baseUrl}/maternal-child-health`, { waitUntil: 'networkidle' });
    await snap('01-maternal-child-health-phc.png');

    // 2. Mobile Medical Unit Management
    await setSession(page, baseUrl, dmho);
    await page.goto(`${baseUrl}/mobile-medical-units`, { waitUntil: 'networkidle' });
    await snap('02-mobile-medical-units-dashboard.png');

    // 3. Remote Specialist Consultation
    await setSession(page, baseUrl, phcMo);
    await page.goto(`${baseUrl}/specialist-consultation`, { waitUntil: 'networkidle' });
    await snap('03-remote-specialist-consultation.png');

    // 4. Healthcare Accessibility Intelligence GIS
    await setSession(page, baseUrl, dmho);
    await page.goto(`${baseUrl}/healthcare-accessibility`, { waitUntil: 'networkidle' });
    await snap('04-healthcare-accessibility-gis.png');

    // 5. Public Health Surveillance & Early Warning
    await setSession(page, baseUrl, pho);
    await page.goto(`${baseUrl}/public-health-surveillance`, { waitUntil: 'networkidle' });
    await snap('05-public-health-surveillance-ewma.png');

    // 6. Responsive 360px Mobile Maternal & Child (ASHA Worker)
    await page.setViewportSize({ width: 360, height: 800 });
    await setSession(page, baseUrl, asha);
    await page.goto(`${baseUrl}/maternal-child-health`, { waitUntil: 'networkidle' });
    await snap('06-maternal-child-mobile-360px.png');

    console.log(`Captured ${shots.length} advanced rural module screenshots. Page errors: ${pageErrors.length}`);
    if (pageErrors.length > 0) console.error('Page errors:', pageErrors);
    await context.close();
  } finally {
    await browser.close();
    apiServer.closeAllConnections?.();
    webServer.closeAllConnections?.();
    apiServer.close();
    webServer.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
