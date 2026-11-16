import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

/**
 * Testes de ponta a ponta no navegador. Sobem um backend e um frontend PRÓPRIOS, em portas e com banco
 * separados do ambiente de desenvolvimento (nenhum dado seu é tocado):
 *   backend 18080 (PostgreSQL embutido em e2e/.data, apagado a cada execução) · frontend 15173
 * Usa o Google Chrome instalado na máquina (o download do Chromium do Playwright depende de rede sem proxy TLS).
 * Pare os servidores nessas portas antes de rodar, se existirem.
 */
const API_PORT = 18080;
const WEB_PORT = 15173;
const data = resolve('e2e/.data/pg');

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome',
    timezoneId: 'America/Sao_Paulo',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'mobile', testMatch: /visitante\.spec\.ts/, use: { ...devices['Pixel 5'], channel: 'chrome' } },
  ],
  webServer: [
    {
      command: `([ -f '${data}/postmaster.pid' ] && kill $(head -1 '${data}/postmaster.pid') 2>/dev/null; sleep 1; rm -rf '${data}') &&  DEV_DATA_DIR='${data}' DEV_PG_PORT=54330 SERVER_PORT=${API_PORT} APP_ALLOWED_ORIGIN=http://localhost:${WEB_PORT} ../backend/mvn.sh spring-boot:test-run > e2e/.backend.log 2>&1`,
      url: `http://localhost:${API_PORT}/actuator/health`,
      timeout: 240_000,
      reuseExistingServer: false,
    },
    {
      command: `API_PROXY=http://localhost:${API_PORT} npx vite --port ${WEB_PORT} --strictPort --host 127.0.0.1`,
      url: `http://localhost:${WEB_PORT}`,
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
