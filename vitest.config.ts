import { writeFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import type { Reporter } from 'vitest/node';

/** Writes the count the evidence page shows, and only after a full, green run. */
const countReporter: Reporter = {
  onTestRunEnd(modules, errors, reason) {
    const filtered = process.argv.length > 3;
    if (filtered || reason !== 'passed' || errors.length > 0) return;
    const tests = modules.flatMap((m) => [...m.children.allTests()]);
    if (tests.some((t) => t.result().state !== 'passed')) return;
    const count = { command: 'npm test', passed: tests.length, files: modules.length };
    writeFileSync('evidence/test-count.json', `${JSON.stringify(count, null, 2)}\n`);
  },
};

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/worker/**/*.test.ts'],
    reporters: ['default', countReporter],
  },
});
