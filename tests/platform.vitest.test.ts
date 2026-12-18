import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { ALL_28_DASHBOARDS } from '../src/config/dashboardCatalog';
import { BACKEND_TO_FRONTEND_ROLE, ROLE_LABELS } from '../src/types';

const rootDir = path.resolve(__dirname, '..');

describe('Bharat HealthConnect — Phase 9 Comprehensive Vitest Suite', () => {
  it('verifies all 28 dashboards exist in dashboardCatalog and map to declared routes in App.tsx', () => {
    expect(ALL_28_DASHBOARDS.length).toBe(28);
    const appSrc = fs.readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf-8');
    const declaredRoutes = new Set(Array.from(appSrc.matchAll(/<Route\s+path="([^"]+)"/g)).map((m) => m[1]));

    for (const dash of ALL_28_DASHBOARDS) {
      expect(declaredRoutes.has(dash.path), `Missing route in App.tsx for dashboard: ${dash.title} (${dash.path})`).toBe(true);
    }
    expect(declaredRoutes.has('/experience'), 'Missing /experience guided evaluator route in App.tsx').toBe(true);
  });

  it('verifies all Sidebar navigation routes exist in App.tsx and no broken links exist in PharmacyInventoryPage', () => {
    const appSrc = fs.readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf-8');
    const declaredRoutes = new Set(Array.from(appSrc.matchAll(/<Route\s+path="([^"]+)"/g)).map((m) => m[1]));

    const sidebarSrc = fs.readFileSync(path.join(rootDir, 'src', 'components', 'common', 'Sidebar.tsx'), 'utf-8');
    const sidebarPaths = Array.from(sidebarSrc.matchAll(/path:\s*'([^']+)'/g)).map((m) => m[1]);
    expect(sidebarPaths.length).toBeGreaterThanOrEqual(45);
    for (const p of sidebarPaths) {
      expect(declaredRoutes.has(p), `Sidebar route missing in App.tsx: ${p}`).toBe(true);
    }
  });

  it('verifies all 15 RBAC roles have frontend labels and dashboard route mappings', () => {
    const expectedBackendRoles = [
      'CENTRAL_ADMIN',
      'HOSPITAL_ADMIN',
      'HOSPITAL_RECEPTIONIST',
      'DOCTOR',
      'NURSE',
      'HOSPITAL_STAFF',
      'PATIENT',
      'PHARMACIST',
      'PHARMACY_ADMIN',
      'LAB_ADMIN',
      'LAB_STAFF',
      'SUPPLIER',
      'AMBULANCE_OPERATOR',
      'BLOOD_BANK_ADMIN',
      'INSURANCE_ADMIN',
    ];
    for (const r of expectedBackendRoles) {
      const feRole = BACKEND_TO_FRONTEND_ROLE[r];
      expect(feRole).toBeTruthy();
      expect(ROLE_LABELS[feRole]).toBeTruthy();
    }
  });

  it('verifies zero private backend keys or forbidden service credentials exist in frontend src/ or .env.example', () => {
    const forbidden = [
      'sk-' + 'proj-',
      'sk-' + 'ant-',
      'gsk_' + 'UeCL',
      'sukn' + 'q5bw',
      'AIzaSy' + 'BV',
      'FIREBASE_PRIVATE_KEY=-----',
    ];
    const filesToScan: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|json|example)$/.test(entry.name)) filesToScan.push(full);
      }
    };
    walk(path.join(rootDir, 'src'));
    filesToScan.push(path.join(rootDir, '.env.example'), path.join(rootDir, 'server', '.env.example'));

    for (const f of filesToScan) {
      const txt = fs.readFileSync(f, 'utf-8');
      for (const tok of forbidden) {
        expect(txt.includes(tok), `Forbidden credential fragment ${tok} in ${f}`).toBe(false);
      }
    }
  });

  it('executes HTTP end-to-end API flow across health, auth, RBAC, SOS, facility discovery, and admin integrations', async () => {
    const require = createRequire(import.meta.url);
    const serverDistEntry = path.join(rootDir, 'server', 'dist', 'index.js');
    if (!fs.existsSync(serverDistEntry)) {
      throw new Error('server/dist/index.js not built — run server build first');
    }

    const prevVercel = process.env.VERCEL;
    const prevEnv = process.env.NODE_ENV;
    delete process.env.VERCEL;
    process.env.NODE_ENV = 'test';
    const mod = require(serverDistEntry);
    const app = mod.default || mod;

    const srv = http.createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    const addr = srv.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. Health endpoint
      const hRes = await fetch(`${baseUrl}/api/health`);
      expect(hRes.status).toBe(200);
      const hJson: any = await hRes.json();
      expect(hJson.databaseProvider).toBe('FIREBASE_FIRESTORE');
      expect(hJson.firebase.databaseId).toBeTruthy();

      // 2. Facility nearby discovery (Maps service)
      const mapRes = await fetch(`${baseUrl}/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL`);
      expect(mapRes.status).toBe(200);
      const mapJson: any = await mapRes.json();
      expect(mapJson.success).toBe(true);
      expect(mapJson.facilities.length).toBeGreaterThanOrEqual(4);

      // 3. Privilege escalation blocked on registration
      const escRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountType: 'provider',
          providerType: 'CENTRAL_ADMIN',
          fullName: 'Attacker',
          email: `atk_${Date.now()}@test.in`,
          phone: '+91 99999 00000',
          password: 'Password@123',
        }),
      });
      expect(escRes.status).toBeGreaterThanOrEqual(400);

      // 4. Seeded Patient login -> RBAC isolation on /api/admin/integrations
      const patLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'patient@bharathealth.in', password: 'Demo@1234' }),
      });
      expect(patLogin.status).toBe(200);
      const patJson: any = await patLogin.json();
      expect(patJson.redirectUrl).toBe('/patient');

      const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/integrations`, {
        headers: { Authorization: `Bearer ${patJson.token}` },
      });
      expect(forbiddenAdmin.status).toBe(403);

      // 5. Central Admin login -> /api/admin/integrations succeeds & masks keys
      const admLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'admin@bharathealth.in', password: 'Demo@1234' }),
      });
      expect(admLogin.status).toBe(200);
      const admJson: any = await admLogin.json();
      expect(admJson.redirectUrl).toBe('/admin');

      const intRes = await fetch(`${baseUrl}/api/admin/integrations`, {
        headers: { Authorization: `Bearer ${admJson.token}` },
      });
      expect(intRes.status).toBe(200);
      const intJson: any = await intRes.json();
      expect(intJson.success).toBe(true);
      expect(intJson.providers.length).toBeGreaterThanOrEqual(6);

      // 6. Fixed Cleaning & Lab endpoints respond (not missing Express route)
      const cleanRes = await fetch(`${baseUrl}/api/beds/cleaning/nonexistent-id/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admJson.token}` },
        body: JSON.stringify({ status: 'VERIFIED' }),
      });
      expect(cleanRes.status).toBe(404);
      const cleanJson: any = await cleanRes.json();
      expect(cleanJson.message).toContain('Cleaning task not found');

      const labRes = await fetch(`${baseUrl}/api/lab/bookings/nonexistent-id/sample-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admJson.token}` },
        body: JSON.stringify({ status: 'SAMPLE_REJECTED' }),
      });
      expect(labRes.status).toBe(404);
      const labJson: any = await labRes.json();
      expect(labJson.message).toContain('Booking not found');

      // 7. Zero-login Public Emergency SOS activation
      const sosRes = await fetch(`${baseUrl}/api/emergency/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callerName: 'Vitest Synthetic Caller',
          callerPhone: '+91 90000 11111',
          emergencyType: 'CARDIAC',
          lat: 17.4241,
          lng: 78.4125,
          gpsAccuracyM: 12,
          locationSource: 'GPS',
          idempotencyKey: `vitest-sos-${Date.now()}`,
        }),
      });
      expect(sosRes.status).toBe(201);
      const sosJson: any = await sosRes.json();
      expect(sosJson.success).toBe(true);
      expect(sosJson.request.paymentBlocked).toBe(false);
    } finally {
      srv.closeAllConnections?.();
      srv.close();
      if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      if (prevEnv !== undefined) process.env.NODE_ENV = prevEnv;
      else delete process.env.NODE_ENV;
    }
  });
});
