import { copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { runRemediateMode } from '../../src/modes/remediate.js';
import type { ActionConfig } from '../../src/config.js';
import { setupWorkspace } from './helpers.js';

// Exercises remediate mode against the REAL JS client and the shared stage
// backend (no mocks). Needs: Maven toolchain, network, TRUSTIFY_DA_BACKEND_URL.
const here = dirname(fileURLToPath(import.meta.url));

function baseConfig(overrides: Partial<ActionConfig> = {}): ActionConfig {
  return {
    mode: 'remediate',
    backendUrl: null,
    providers: [],
    sources: [],
    groupBy: 'bundle',
    dryRun: true,
    labels: ['trustify-da'],
    branchPrefix: 'trustify-da',
    remediation: {},
    failOn: {},
    ...overrides,
  };
}

describe.skipIf(!process.env.TRUSTIFY_DA_BACKEND_URL)('remediate mode (e2e)', () => {
  describe('Maven — direct versions', () => {
    let readOutputs: () => Promise<Map<string, string>>;

    beforeAll(async () => {
      const env = await setupWorkspace('mvn');
      await copyFile(join(here, '../fixtures/pom.xml'), join(env.workspace, 'pom.xml'));
      readOutputs = env.readOutputs;
    });

    it('finds remediations for a vulnerable Maven project', async () => {
      await runRemediateMode(baseConfig());
      const outputs = await readOutputs();
      expect(Number(outputs.get('remediation-count'))).toBeGreaterThan(0);
    });
  });

  describe('Maven — property-based versions', () => {
    let readOutputs: () => Promise<Map<string, string>>;

    beforeAll(async () => {
      const env = await setupWorkspace('mvn-props');
      await copyFile(
        join(here, '../fixtures/pom-with-properties.xml'),
        join(env.workspace, 'pom.xml')
      );
      readOutputs = env.readOutputs;
    });

    it('finds remediations when versions are declared via Maven properties', async () => {
      await runRemediateMode(baseConfig());
      const outputs = await readOutputs();
      expect(Number(outputs.get('remediation-count'))).toBeGreaterThan(0);
    });
  });

  describe('Gradle — TOML version catalog', () => {
    let readOutputs: () => Promise<Map<string, string>>;

    beforeAll(async () => {
      const env = await setupWorkspace('gradle');
      await copyFile(
        join(here, '../fixtures/libs.versions.toml'),
        join(env.workspace, 'libs.versions.toml')
      );
      readOutputs = env.readOutputs;
    });

    it('completes without error and emits remediation-count for a Gradle version catalog', async () => {
      await runRemediateMode(baseConfig());
      const outputs = await readOutputs();
      // The backend may or may not flag these versions; the output must exist and be numeric.
      expect(Number(outputs.get('remediation-count'))).toBeGreaterThanOrEqual(0);
    });
  });
});
