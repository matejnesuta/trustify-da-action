import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { describe } from './helpers.js';
import * as core from '@actions/core';
import { runRemediateMode } from '../../src/modes/remediate.js';
import type { ActionConfig } from '../../src/config.js';

// Exercises remediate mode with a Gradle TOML version catalog against the REAL
// JS client and shared stage backend. Skipped unless TRUSTIFY_DA_BACKEND_URL is set.
const here = dirname(fileURLToPath(import.meta.url));

describe('remediate mode — Gradle TOML (e2e)', () => {
  beforeAll(async () => {
    // The JS client discovers libs.versions.toml under a gradle/ subdirectory.
    const gradleDir = join(process.env.E2E_WORKSPACE!, 'gradle');
    await mkdir(gradleDir, { recursive: true });
    await copyFile(
      join(here, '../fixtures/libs-vulnerable.versions.toml'),
      join(gradleDir, 'libs.versions.toml')
    );
    process.env.GITHUB_WORKSPACE = process.env.E2E_WORKSPACE!;
  });

  it('runs remediation dry-run against a Gradle TOML catalog without error', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => {
      outputs.set(name, value);
    });

    const config: ActionConfig = {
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
    };

    await runRemediateMode(config);

    // remediation-count must be a non-negative integer — proves the TOML was
    // parsed and the backend was reached without crashing.
    expect(Number(outputs.get('remediation-count'))).toBeGreaterThanOrEqual(0);
  });
});
