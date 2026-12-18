const roundDefaults = [
  { key: 'aptitude', title: 'Aptitude', category: 'aptitude', questionCount: 10, durationMinutes: 20, passingPercentage: 60 },
  { key: 'verbal', title: 'Verbal', category: 'verbal', questionCount: 10, durationMinutes: 20, passingPercentage: 60 },
  { key: 'technical', title: 'Technical', category: 'technical', questionCount: 15, durationMinutes: 30, passingPercentage: 60 },
];

function createDefaultRounds(questionIds = {}) {
  return roundDefaults.map((round) => ({
    ...round,
    questionIds: [...(questionIds[round.category] || [])],
  }));
}

module.exports = { roundDefaults, createDefaultRounds };
