const { matchSkills } = require('../utils/skills');

function sameText(left, right) {
  return String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
}

function includesText(list, value) {
  return (list || []).some((item) => sameText(item, value));
}

function evaluateEligibility({ user, profile, opportunity, alreadyApplied = false }) {
  const reasons = [];
  if (!user || !user.isActive) reasons.push('Your account is not active.');
  if (!opportunity || opportunity.status !== 'published') {
    reasons.push('This opportunity is not open for applications.');
  }
  if (opportunity?.deadline && new Date(opportunity.deadline).getTime() < Date.now()) {
    reasons.push('The deadline has passed.');
  }
  if (alreadyApplied) reasons.push('You have already applied to this opportunity.');

  const branches = opportunity?.eligibleBranches || [];
  const courses = opportunity?.eligibleCourses || [];
  const years = opportunity?.graduationYears || [];
  const backlogLimit = opportunity?.maxActiveBacklogs;

  if (branches.length) {
    if (!profile?.branch) reasons.push('Add your branch before applying.');
    else if (!includesText(branches, profile.branch)) reasons.push('Your branch is not eligible.');
  }
  if (courses.length) {
    if (!profile?.course) reasons.push('Add your course before applying.');
    else if (!includesText(courses, profile.course)) reasons.push('Your course is not eligible.');
  }
  if (years.length) {
    if (!profile?.graduationYear) reasons.push('Add your graduation year before applying.');
    else if (!years.map(Number).includes(Number(profile.graduationYear))) {
      reasons.push('Your graduation year does not match.');
    }
  }
  if (backlogLimit != null) {
    if (profile?.activeBacklogs == null) reasons.push('Add your active backlog count before applying.');
    else if (Number(profile.activeBacklogs) > Number(backlogLimit)) {
      reasons.push(Number(backlogLimit) === 0
        ? 'You have active backlogs.'
        : `You have more active backlogs than the allowed maximum of ${backlogLimit}.`);
    }
  }

  return { eligible: reasons.length === 0, reasons };
}

function buildSkillMatch(profile, opportunity) {
  return matchSkills(profile?.technicalSkills || [], opportunity?.requiredSkills || []);
}

module.exports = { evaluateEligibility, buildSkillMatch };
