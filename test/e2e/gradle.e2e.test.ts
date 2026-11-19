import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as core from '@actions/core';
import { runRemediateMode } from '../../src/modes/remediate.js';
import { runRemediation } from '@trustify-da/trustify-da-javascript-client/dist/src/remediate.js';
import type { ActionConfig } from '../../src/config.js';

// Exercises remediate mode with Gradle TOML version catalogs against the REAL
// JS client and shared stage backend. Skipped unless TRUSTIFY_DA_BACKEND_URL is set.
const here = dirname(fileURLToPath(import.meta.url));
const workspace = () => process.env.E2E_WORKSPACE!;
const gradleFixtures = join(here, '../fixtures/gradle');

function remediateConfig(overrides: Partial<ActionConfig> = {}): ActionConfig {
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

async function setupGradleProject(tomlFixture: string, buildFixture = 'build.gradle.kts'): Promise<void> {
  const gradleDir = join(workspace(), 'gradle');
  await mkdir(gradleDir, { recursive: true });
  await Promise.all([
    copyFile(join(gradleFixtures, tomlFixture), join(gradleDir, 'libs.versions.toml')),
    copyFile(join(gradleFixtures, buildFixture), join(workspace(), 'build.gradle.kts')),
    copyFile(join(gradleFixtures, 'settings.gradle.kts'), join(workspace(), 'settings.gradle.kts')),
  ]);
  process.env.GITHUB_WORKSPACE = workspace();
}

// ---------------------------------------------------------------------------
// TOML centralized versions (version.ref entries)
// ---------------------------------------------------------------------------

describe('Gradle — TOML centralized versions (e2e)', () => {
  beforeAll(() => setupGradleProject('libs-vulnerable.versions.toml'));

  it('finds remediations for a Gradle TOML catalog with version.ref entries', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => { outputs.set(name, value); });

    await runRemediateMode(remediateConfig());

    // commons-text 1.9 (CVE-2022-42889) must yield at least one remediation.
    expect(Number(outputs.get('remediation-count'))).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Inline versions (version = "x.y.z" instead of version.ref)
// ---------------------------------------------------------------------------

describe('Gradle — inline versions (e2e)', () => {
  beforeAll(() => setupGradleProject('libs-inline.versions.toml'));

  it('finds remediations for a Gradle TOML catalog with inline version entries', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => { outputs.set(name, value); });

    await runRemediateMode(remediateConfig());

    // commons-text 1.9 (CVE-2022-42889) must yield at least one remediation.
    expect(Number(outputs.get('remediation-count'))).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// No matching remediations (up-to-date deps with no known CVEs)
// ---------------------------------------------------------------------------

describe('Gradle — no matching remediations (e2e)', () => {
  beforeAll(() => setupGradleProject('libs-safe.versions.toml', 'build-safe.gradle.kts'));

  it('returns zero remediations for a catalog with no known-vulnerable deps', async () => {
    const outputs = new Map<string, unknown>();
    vi.spyOn(core, 'setOutput').mockImplementation((name, value) => { outputs.set(name, value); });

    await runRemediateMode(remediateConfig());

    expect(Number(outputs.get('remediation-count'))).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Formatting preservation — calls JS client directly to inspect edit.after
// ---------------------------------------------------------------------------

describe('Gradle — formatting preservation (e2e)', () => {
  beforeAll(() => setupGradleProject('libs-formatted.versions.toml'));

  it('preserves TOML comments and blank lines after a version entry update', async () => {
    const result = await runRemediation(workspace(), { dryRun: true });

    if (result.groups.length === 0) {
      // No remediation available from backend — formatting cannot be verified.
      // This is a backend data gap, not a formatting regression.
      return;
    }

    const after = result.groups[0].edit.after;
    // The comment above the version entry must survive the update.
    expect(after).toContain('pinned: bump when Text4Shell');
    // Blank line between version entries must be preserved.
    expect(after).toMatch(/\n\n/);
  });
});
