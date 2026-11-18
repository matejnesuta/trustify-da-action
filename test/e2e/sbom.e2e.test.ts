import { copyFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { runSbomMode } from '../../src/modes/sbom.js';
import type { ActionConfig } from '../../src/config.js';
import { setupWorkspace } from './helpers.js';

// Exercises SBOM mode against the REAL JS client (no backend call needed).
// Needs: Maven toolchain. Skipped unless TRUSTIFY_DA_BACKEND_URL is set as a
// proxy for the full e2e environment being available (Java/Maven installed).
const here = dirname(fileURLToPath(import.meta.url));

function baseConfig(): ActionConfig {
  return {
    mode: 'sbom',
    backendUrl: null,
    providers: [],
    sources: [],
    groupBy: 'bundle',
    dryRun: false,
    labels: ['trustify-da'],
    branchPrefix: 'trustify-da',
    remediation: {},
    failOn: {},
  };
}

describe.skipIf(!process.env.TRUSTIFY_DA_BACKEND_URL)('sbom mode (e2e)', () => {
  let workspace: string;
  let readOutputs: () => Promise<Map<string, string>>;

  beforeAll(async () => {
    const env = await setupWorkspace('sbom');
    workspace = env.workspace;
    // RUNNER_TEMP controls where SBOM files land; point it at our temp workspace.
    process.env.RUNNER_TEMP = workspace;
    await copyFile(join(here, '../fixtures/pom.xml'), join(workspace, 'pom.xml'));
    readOutputs = env.readOutputs;
  });

  it('generates a CycloneDX SBOM file for the Maven project', async () => {
    await runSbomMode(baseConfig());

    const outputs = await readOutputs();
    const sbomPath = outputs.get('sbom-path');
    expect(sbomPath).toBeTruthy();

    const files = await readdir(sbomPath!);
    const cdxFiles = files.filter((f) => f.endsWith('.cdx.json'));
    expect(cdxFiles.length).toBeGreaterThan(0);
  });
});
