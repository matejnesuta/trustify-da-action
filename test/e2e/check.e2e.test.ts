import { copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { runCheckMode } from '../../src/modes/check.js';
import type { ActionConfig } from '../../src/config.js';
import { setupWorkspace } from './helpers.js';

// Exercises check mode against the REAL JS client and the shared stage backend
// (no mocks). Needs: Maven toolchain, network, TRUSTIFY_DA_BACKEND_URL.
const here = dirname(fileURLToPath(import.meta.url));

function baseConfig(overrides: Partial<ActionConfig> = {}): ActionConfig {
  return {
    mode: 'check',
    backendUrl: null,
    providers: [],
    sources: [],
    groupBy: 'bundle',
    dryRun: false,
    labels: ['trustify-da'],
    branchPrefix: 'trustify-da',
    remediation: {},
    failOn: {},
    ...overrides,
  };
}

describe.skipIf(!process.env.TRUSTIFY_DA_BACKEND_URL)('check mode (e2e)', () => {
  let readOutputs: () => Promise<Map<string, string>>;

  beforeAll(async () => {
    const env = await setupWorkspace('check');
    await copyFile(join(here, '../fixtures/pom.xml'), join(env.workspace, 'pom.xml'));
    readOutputs = env.readOutputs;
  });

  it('scans a Maven project and emits non-negative numeric outputs for all severities', async () => {
    await runCheckMode(baseConfig());
    const outputs = await readOutputs();

    for (const key of [
      'critical-count',
      'high-count',
      'medium-count',
      'low-count',
      'remediation-count',
      'license-conflicts',
    ]) {
      expect(outputs.has(key), `output '${key}' must be set`).toBe(true);
      expect(Number(outputs.get(key))).toBeGreaterThanOrEqual(0);
    }
  });

  it('does not set process.exitCode when no fail-on threshold is configured', async () => {
    const before = process.exitCode;
    await runCheckMode(baseConfig({ failOn: {} }));
    // If no threshold is configured, the action must not mark the step failed
    // regardless of what vulnerabilities were found.
    expect(process.exitCode).toBe(before);
  });
});
