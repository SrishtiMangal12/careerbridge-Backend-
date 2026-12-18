function profileCompletion(user, profile) {
  const checks = [
    { key: 'name', label: 'Add your full name', done: Boolean(user?.name) },
    { key: 'phone', label: 'Add your phone number', done: Boolean(user?.phone) },
    { key: 'photo', label: 'Upload a profile photo', done: Boolean(user?.profilePhoto) },
    { key: 'college', label: 'Add your college', done: Boolean(profile?.college) },
    { key: 'enrollmentNumber', label: 'Add your enrollment number', done: Boolean(profile?.enrollmentNumber) },
    { key: 'course', label: 'Add your course', done: Boolean(profile?.course) },
    { key: 'branch', label: 'Add your branch', done: Boolean(profile?.branch) },
    { key: 'semester', label: 'Add your semester', done: profile?.semester != null },
    { key: 'graduationYear', label: 'Add your graduation year', done: Boolean(profile?.graduationYear) },
    {
      key: 'backlogs',
      label: 'Add active and total backlog counts',
      done: profile?.activeBacklogs != null && profile?.totalBacklogs != null,
    },
    { key: 'skills', label: 'Add at least one technical skill', done: (profile?.technicalSkills || []).length > 0 },
    { key: 'resume', label: 'Upload your resume', done: Boolean(profile?.resume?.storedName) },
  ];
  const completed = checks.filter((item) => item.done).length;
  return {
    percentage: Math.round((completed / checks.length) * 100),
    completed,
    total: checks.length,
    checks,
    suggestions: checks.filter((item) => !item.done).map((item) => item.label),
  };
}

module.exports = { profileCompletion };
