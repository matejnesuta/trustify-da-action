import { copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { describe } from './helpers.js';
import * as core from '@actions/core';
import { runRemediateMode } from '../../src/modes/remediate.js';
import type { ActionConfig } from '../../src/config.js';

// Exercises remediate mode against the REAL JS client and the shared stage
// backend (no mocks). It needs a Maven toolchain and network, so it is skipped
// unless TRUSTIFY_DA_BACKEND_URL is set (see vitest.e2e.config.ts).
const here = dirname(fileURLToPath(import.meta.url));

describe('remediate mode (e2e)', () => {
  beforeAll(async () => {
    // Copy the vulnerable fixture into the shared workspace so remediation
    // never edits the repo's own fixture.
    await copyFile(join(here, '../fixtures/pom.xml'), join(process.env.E2E_WORKSPACE!, 'pom.xml'));
    process.env.GITHUB_WORKSPACE = process.env.E2E_WORKSPACE!;
  });

  it('finds remediations for a vulnerable Maven project', async () => {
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

    expect(Number(outputs.get('remediation-count'))).toBeGreaterThan(0);
  });
});
