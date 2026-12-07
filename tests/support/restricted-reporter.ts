import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';

// Playwright errors and call logs can contain credential-fill actions or OIDC
// callback parameters. Only fixed scenario step names and outcomes leave the probe.
export default class RestrictedReporter implements Reporter {
  onStepEnd(_test: TestCase, _result: TestResult, step: TestStep) {
    if (step.category === 'test.step') {
      console.log(`${step.error ? 'FAIL' : 'PASS'} ${step.title}`);
      if (
        !step.error &&
        step.title === 'verify opt-in, manifest and loopback certificate'
      ) {
        const sha = process.env.ERP4US_RESTRICTED_MANIFEST_SHA256;
        if (sha && /^[a-f0-9]{64}$/.test(sha))
          console.log(`Manifest SHA-256: ${sha}`);
      }
    }
  }

  onEnd(result: FullResult) {
    console.log(`Restricted browser acceptance: ${result.status}`);
  }
}
