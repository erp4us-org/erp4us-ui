import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import type { Page, TestInfo } from '@playwright/test';

export async function captureDesignReference(
  page: Page,
  testInfo: TestInfo,
  scenario: string,
  setup = 'Running Angular application with synthetic browser API fixtures',
  sourceSha?: string,
) {
  const filename = testInfo.outputPath(`design-reference-${scenario}`);
  const markup = page.locator('html');
  await page.screenshot({ path: `${filename}.png`, animations: 'disabled' });
  await writeFile(
    `${filename}.json`,
    `${JSON.stringify(
      {
        sourceSha:
          sourceSha ??
          execFileSync('git', ['rev-parse', 'HEAD'], {
            encoding: 'utf8',
          }).trim(),
        trackedChanges: sourceSha
          ? false
          : Boolean(
              execFileSync(
                'git',
                ['status', '--porcelain', '--untracked-files=no'],
                {
                  encoding: 'utf8',
                },
              ).trim(),
            ),
        scenario,
        route: new URL(page.url()).pathname,
        viewport: page.viewportSize(),
        locale: await markup.getAttribute('lang'),
        theme: await markup.getAttribute('data-theme'),
        colorScheme: await markup.evaluate(
          (root) => getComputedStyle(root).colorScheme,
        ),
        density: await markup.getAttribute('data-density'),
        setup,
      },
      null,
      2,
    )}\n`,
  );
}
