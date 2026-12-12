import { defineConfig } from '@playwright/test';
// Expects API on :8000 and web on :5173 (see README).
export default defineConfig({ testDir: './e2e', use: { baseURL: 'http://localhost:5173' }, timeout: 60_000 });
