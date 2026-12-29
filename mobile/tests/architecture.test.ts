import fs from 'node:fs';
import path from 'node:path';
import { EXTENDED_GOV_RURAL_WORKSPACES, ROLE_TO_ROUTE_GROUP, WORKSPACES_28 } from '@/types';
import { LANGUAGE_STATUS_REGISTRY, SUPPORTED_LANGUAGES, resources } from '@/locales/i18n';

const MOBILE_ROOT = path.resolve(__dirname, '..');

function routeExistsInApp(routePath: string): boolean {
  const clean = routePath.split('?')[0].replace(/^\//, '');
  const candidates = [
    path.join(MOBILE_ROOT, 'app', `${clean}.tsx`),
    path.join(MOBILE_ROOT, 'app', clean, 'index.tsx'),
  ];
  return candidates.some((c) => fs.existsSync(c));
}

describe('Mobile Architecture, 29 RBAC Roles, 37 Workspaces & Security Parity', () => {
  test('all 29 backend RBAC roles map to existing Expo Router screens', () => {
    const roles = Object.keys(ROLE_TO_ROUTE_GROUP);
    expect(roles.length).toBe(29);
    for (const [, route] of Object.entries(ROLE_TO_ROUTE_GROUP)) {
      expect(routeExistsInApp(route)).toBe(true);
    }
  });

  test('all 28 core + 9 government/rural/specialist/MMU workspaces resolve to implemented TSX screens', () => {
    expect(WORKSPACES_28.length).toBe(28);
    expect(EXTENDED_GOV_RURAL_WORKSPACES.length).toBe(9);
    for (const ws of [...WORKSPACES_28, ...EXTENDED_GOV_RURAL_WORKSPACES]) {
      expect(routeExistsInApp(ws.route)).toBe(true);
    }
  });

  test('all 12 languages tracked with 6 verified enabled Indian languages & drug-name safety notice', () => {
    expect(LANGUAGE_STATUS_REGISTRY.length).toBe(12);
    const expected = ['en-IN', 'te-IN', 'hi-IN', 'ta-IN', 'kn-IN', 'ml-IN'];
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(expected);
    for (const lang of expected) {
      const dict = (resources as any)[lang]?.translation;
      expect(dict).toBeDefined();
      expect(dict.emergencySos).toBeTruthy();
      expect(dict.aiDisclaimer).toBeTruthy();
      expect(dict.drugNameNotice).toBeTruthy();
    }
  });

  test('zero private API keys or Firebase Admin private keys exist anywhere in mobile source', () => {
    const forbiddenPatterns = [
      /-----BEGIN PRIVATE KEY-----/,
      /FIREBASE_PRIVATE_KEY/,
      /sk-ant-[a-zA-Z0-9]+/,
      /sk-proj-[a-zA-Z0-9]+/,
      /gsk_[a-zA-Z0-9]+/,
      /AIzaSy[a-zA-Z0-9_-]{20,}/,
    ];
    const scanDir = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.expo' || entry.name === 'tests') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scanDir(full);
        else if (/\.(ts|tsx|js|json|env)/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf-8');
          for (const pat of forbiddenPatterns) {
            expect(pat.test(content)).toBe(false);
          }
        }
      }
    };
    scanDir(MOBILE_ROOT);
  });
});
