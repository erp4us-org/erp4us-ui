import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

type Caption = (
  text: string,
  hold?: number,
  screenshot?: string,
) => Promise<void>;

export async function recordWalkthrough(
  page: Page,
  browser: Browser,
  testInfo: TestInfo,
  scenario: string,
  title: string,
  run: (caption: Caption) => Promise<void>,
  evidenceLabel = 'Synthetic UI walkthrough',
) {
  function git(...args: string[]) {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
  }
  expect(git('status', '--porcelain'), 'Record from a clean Git checkout').toBe(
    '',
  );
  const commit = git('rev-parse', 'HEAD');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await mkdir(testInfo.outputDir, { recursive: true });
  const staging = await mkdtemp(testInfo.outputPath('recording-'));
  const video = join(staging, 'walkthrough.webm');
  const recordedAt = new Date().toISOString();
  const captions: string[] = [];

  // Holds are for viewers. Visibility and navigation use bounded assertions.
  const caption: Caption = async (text, hold = 2800, screenshot) => {
    captions.push(text);
    const overlay = await page.screencast.showOverlay(
      `<div style="position:absolute;inset:auto 0 52px;text-align:center">
        <span style="display:inline-block;background:#14213a;color:white;padding:10px 18px;border-radius:6px;font:600 19px/1.4 var(--font-ui, sans-serif)">
          ${evidenceLabel} · ${text}
        </span></div>`,
    );
    try {
      if (screenshot) {
        await page.screenshot({
          path: join(staging, screenshot),
          animations: 'disabled',
        });
      }
      await page.waitForTimeout(hold);
    } finally {
      await overlay.dispose();
    }
  };

  try {
    const recording = await page.screencast.start({
      path: video,
      size: { width: 1280, height: 800 },
      fps: 25,
    });
    try {
      await page.screencast.showActions({ style: { title: 'display: none' } });
      await run(caption);
    } finally {
      await recording.dispose();
    }

    expect(
      (await stat(video)).size,
      'Saved WebM must contain video',
    ).toBeGreaterThan(0);
    await writeFile(
      join(staging, 'transcript.md'),
      [
        `# ${title}`,
        '',
        'Silent capture of the Angular UI with a synthetic browser fixture.',
        '',
        ...captions.map((text, index) => `${index + 1}. ${text}`),
        '',
      ].join('\n'),
    );
    await writeFile(
      join(staging, 'provenance.json'),
      JSON.stringify(
        {
          scenario,
          commit,
          recordedAt,
          evidence: 'synthetic-browser-fixture',
          browser: `Chromium ${browser.version()}`,
          viewport: page.viewportSize(),
          locale: 'en-US',
        },
        null,
        2,
      ) + '\n',
    );
    await rename(staging, testInfo.outputPath(scenario));
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
