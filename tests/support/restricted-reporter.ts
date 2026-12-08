import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';

// Playwright errors and call logs can contain credential-fill actions or OIDC
// callback parameters. Print fixed step outcomes and the guard's redacted sample.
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

  onTestEnd(_test: TestCase, result: TestResult) {
    const traffic = result.attachments.find(
      (attachment) =>
        attachment.name === 'restricted-traffic' &&
        attachment.contentType === 'application/json',
    );
    if (traffic?.body)
      console.log(`Rejected browser traffic: ${traffic.body.toString('utf8')}`);
  }

  onEnd(result: FullResult) {
    console.log(`Restricted browser acceptance: ${result.status}`);
  }
}
