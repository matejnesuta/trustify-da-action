import { copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as core from '@actions/core';
import { runCheckMode } from '../../src/modes/check.js';
import type { ActionConfig } from '../../src/config.js';

// Exercises check mode against the REAL JS client and shared stage backend.
// Skipped unless TRUSTIFY_DA_BACKEND_URL is set (see vitest.e2e.config.ts).
const here = dirname(fileURLToPath(import.meta.url));

describe('check mode (e2e)', () => {
  beforeAll(async () => {
    await copyFile(join(here, '../fixtures/maven/pom.xml'), join(process.env.E2E_WORKSPACE!, 'pom.xml'));
    process.env.GITHUB_WORKSPACE = process.env.E2E_WORKSPACE!;
  });

  function makeConfig(overrides: Partial<ActionConfig> = {}): ActionConfig {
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

  it('reports vulnerability counts for a vulnerable Maven project', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => {
      outputs.set(name, value);
    });

    await runCheckMode(makeConfig());

    // Every severity output must be a non-negative integer.
    for (const key of ['critical-count', 'high-count', 'medium-count', 'low-count']) {
      expect(Number(outputs.get(key))).toBeGreaterThanOrEqual(0);
    }
    // The fixture has known-vulnerable deps — expect at least one finding.
    const total =
      Number(outputs.get('critical-count')) +
      Number(outputs.get('high-count')) +
      Number(outputs.get('medium-count')) +
      Number(outputs.get('low-count'));
    expect(total).toBeGreaterThan(0);

    // license-conflicts is always set (may be 0).
    expect(outputs.has('license-conflicts')).toBe(true);
    expect(Number(outputs.get('license-conflicts'))).toBeGreaterThanOrEqual(0);
  });

  it('succeeds with provider filtering (osv only)', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => {
      outputs.set(name, value);
    });

    await runCheckMode(makeConfig({ providers: ['osv'] }));

    expect(Number(outputs.get('critical-count'))).toBeGreaterThanOrEqual(0);
    expect(Number(outputs.get('high-count'))).toBeGreaterThanOrEqual(0);
  });

  it('succeeds with source filtering (osv source only)', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => {
      outputs.set(name, value);
    });

    await runCheckMode(makeConfig({ sources: ['osv'] }));

    expect(Number(outputs.get('critical-count'))).toBeGreaterThanOrEqual(0);
    expect(Number(outputs.get('high-count'))).toBeGreaterThanOrEqual(0);
  });
});
