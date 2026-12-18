const FAQS = [
  {
    test: /eligib|who can apply|backlog|branch|graduation/,
    answer: 'Eligibility is checked on the server for each opportunity. Career Bridge looks at whether your account is active, whether your branch and course match when the opportunity lists them, whether your graduation year matches when one is required, and whether your active backlogs are within the configured limit. If a rule is not set on the opportunity, it is not used. The deadline must still be open and the opportunity must be published. Skill match is shown separately and does not replace eligibility.',
  },
  {
    test: /apply|application|resume/,
    answer: 'Open an opportunity, review the eligibility reasons and skill match, and submit with the resume saved on your profile. You can apply only once to the same opportunity. Track the status from My Applications. Statuses move through Applied, Shortlisted, Interview, Selected, or Rejected.',
  },
  {
    test: /assessment|round|mock|aptitude|verbal|technical/,
    answer: 'Mock assessments use three sequential rounds: Aptitude, Verbal, and Technical. Only Round 1 starts unlocked. The server unlocks the next round only after you pass the previous one. A submission that is below the passing percentage, or an expired timer, keeps the next round locked. Scores are calculated on the server.',
  },
  {
    test: /skill|match/,
    answer: 'Skill match is the number of your saved technical skills that appear in the opportunity\'s required skills, divided by the number of required skills. Matching ignores letter case and duplicates. You can confirm skills extracted from your resume or add them yourself. Confirming skills never silently replaces the list you already saved.',
  },
  {
    test: /deadline|reminder|notification/,
    answer: 'The notification bell lists updates for new opportunities, applications, assessments, and deadline reminders. Eligible students can receive an email about a new published opportunity and a reminder 24 hours before a deadline if they have not applied.',
  },
  {
    test: /password|login|verify/,
    answer: 'Students register from the public form. Placement officers sign in with an account created for the college. Use Forgot password to receive a reset link. You can verify your email from the link sent after registration.',
  },
  {
    test: /dashboard|profile|opportunity/,
    answer: 'Students use the dashboard to see profile completion, applications, recommendations, and deadlines. Placement officers manage students, companies, opportunities, drives, applications, the question bank, and analytics.',
  },
];

async function reply(message) {
  const text = String(message || '').trim();
  if (!text) return { answer: 'Ask a question about opportunities, eligibility, applications, or mock assessments.', source: 'fallback' };
  if (process.env.OPENAI_API_KEY) {
    try {
      const response = await fetch(`${process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content: 'You are the Career Bridge help assistant. Explain how students and placement officers use the platform. Do not invent eligibility outcomes. Say when a decision depends on the opportunity settings and the student profile. Keep answers short.',
            },
            { role: 'user', content: text.slice(0, 1000) },
          ],
        }),
      });
      if (response.ok) {
        const data = await response.json();
        const answer = data.choices?.[0]?.message?.content;
        if (answer) return { answer, source: 'assistant' };
      }
    } catch (error) {
      console.error('[chat:failed]', error.message);
    }
  }
  const found = FAQS.find((item) => item.test.test(text));
  return {
    answer: found ? found.answer : 'I can help with eligibility, applications, resumes, skill match, mock assessments, and notifications. Try asking how a round unlocks or how to apply.',
    source: 'fallback',
  };
}

module.exports = { reply };
