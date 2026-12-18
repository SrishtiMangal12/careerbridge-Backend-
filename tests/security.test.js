const { toCsv } = require('../utils/csv');
const { applicationEmail, safeLink } = require('../templates/emails');
const { schemas } = require('../middleware/schemas');
const { isConfigured, sendMail, outbox } = require('../services/emailService');

describe('output encoding', () => {
  it('neutralizes spreadsheet formulas after leading whitespace', () => {
    const csv = toCsv([
      { value: '=1+1' },
      { value: '\t@SUM(1,2)' },
      { value: 'normal text' },
    ], [{ header: 'value', value: (row) => row.value }]);

    expect(csv).toContain("'=1+1");
    expect(csv).toContain("\"'\t@SUM(1,2)\"");
    expect(csv).toContain('normal text');
  });

  it('escapes names, remarks, and unsafe email links', () => {
    const application = applicationEmail({
      name: '<img src=x onerror=alert(1)>',
      title: 'Role <script>alert(1)</script>',
      status: 'Selected',
      remarks: '</p><script>alert(1)</script>',
    });
    expect(application.html).not.toContain('<script>');
    expect(application.html).toContain('&lt;script&gt;');
    expect(safeLink('javascript:alert(1)')).toBe('#');
  });
});

describe('optional email delivery', () => {
  it('skips email without SMTP configuration and returns normally', async () => {
    const previous = {
      nodeEnv: process.env.NODE_ENV,
      host: process.env.SMTP_HOST,
      from: process.env.SMTP_FROM,
    };
    process.env.NODE_ENV = 'development';
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    try {
      expect(isConfigured()).toBe(false);
      const result = await sendMail({ to: 'student@example.test', subject: 'Optional', html: '<p>Message</p>' });
      expect(result.status).toBe('skipped');
      expect(outbox.at(-1)).toMatchObject({ status: 'skipped', to: 'student@example.test' });
    } finally {
      process.env.NODE_ENV = previous.nodeEnv;
      if (previous.host === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = previous.host;
      if (previous.from === undefined) delete process.env.SMTP_FROM;
      else process.env.SMTP_FROM = previous.from;
      log.mockRestore();
    }
  });
});

describe('assessment round contract', () => {
  const round = (key) => ({
    key,
    title: key,
    category: key,
    questionCount: 10,
    durationMinutes: 20,
    passingPercentage: 60,
  });
  const assessment = {
    title: 'Placement readiness',
    rounds: ['aptitude', 'verbal', 'technical'].map(round),
  };

  it('accepts exactly the required aptitude, verbal, technical sequence', () => {
    expect(schemas.assessment.safeParse({ body: assessment, query: {}, params: {} }).success).toBe(true);
  });

  it('rejects missing or out-of-order rounds', () => {
    expect(schemas.assessment.safeParse({
      body: { ...assessment, rounds: assessment.rounds.slice(0, 2) },
      query: {},
      params: {},
    }).success).toBe(false);
    expect(schemas.assessment.safeParse({
      body: { ...assessment, rounds: [assessment.rounds[1], assessment.rounds[0], assessment.rounds[2]] },
      query: {},
      params: {},
    }).success).toBe(false);
  });
});
