const SKILLS = [
  { label: 'HTML', aliases: ['html5'] },
  { label: 'CSS', aliases: ['css3'] },
  { label: 'JavaScript', aliases: ['js', 'javascript'] },
  { label: 'TypeScript', aliases: ['ts', 'typescript'] },
  { label: 'React', aliases: ['reactjs', 'react.js'] },
  { label: 'Node.js', aliases: ['node', 'nodejs', 'node js'] },
  { label: 'Express.js', aliases: ['express', 'expressjs'] },
  { label: 'MongoDB', aliases: ['mongo'] },
  { label: 'SQL', aliases: ['structured query language'] },
  { label: 'PostgreSQL', aliases: ['postgres'] },
  { label: 'MySQL', aliases: ['my sql'] },
  { label: 'Python', aliases: ['py'] },
  { label: 'Java', aliases: [] },
  { label: 'C++', aliases: ['cpp', 'c plus plus'] },
  { label: 'C Programming', aliases: ['c programming'] },
  { label: 'Data Structures', aliases: ['dsa', 'data structure'] },
  { label: 'REST APIs', aliases: ['rest', 'rest api', 'restful'] },
  { label: 'Git', aliases: ['github'] },
  { label: 'Docker', aliases: [] },
  { label: 'Linux', aliases: [] },
  { label: 'DBMS', aliases: ['database management'] },
  { label: 'Operating Systems', aliases: ['operating system'] },
  { label: 'OOP', aliases: ['object oriented programming'] },
  { label: 'Computer Networks', aliases: ['networking'] },
  { label: 'Machine Learning', aliases: ['ml'] },
  { label: 'Tailwind CSS', aliases: ['tailwind'] },
  { label: 'Redux', aliases: [] },
  { label: 'Next.js', aliases: ['nextjs', 'next'] },
  { label: 'Excel', aliases: ['microsoft excel'] },
];

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function canonicalize(input) {
  const normalized = String(input || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return '';
  for (const skill of SKILLS) {
    if (skill.label.toLowerCase() === normalized) return skill.label;
    if (skill.aliases.some((alias) => alias === normalized)) return skill.label;
  }
  return normalized.replace(/\b\w/g, (char) => char.toUpperCase());
}

function uniqueSkills(list) {
  const seen = new Set();
  const output = [];
  for (const item of list || []) {
    const label = canonicalize(item);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    output.push(label);
  }
  return output;
}

function extractSkillsFromText(text) {
  const haystack = ` ${text || ''} `;
  const found = [];
  const ordered = [...SKILLS].sort((a, b) => b.label.length - a.label.length);
  for (const skill of ordered) {
    const terms = [skill.label, ...skill.aliases].sort((a, b) => b.length - a.length);
    const matched = terms.some((term) => {
      const pattern = new RegExp(`(^|[^A-Za-z0-9.+#])${escapeRegExp(term)}([^A-Za-z0-9.+#]|$)`, 'i');
      return pattern.test(haystack);
    });
    if (matched) found.push(skill.label);
  }
  return uniqueSkills(found);
}

function matchSkills(studentSkills, requiredSkills) {
  const student = uniqueSkills(studentSkills);
  const required = uniqueSkills(requiredSkills);
  const studentKeys = new Set(student.map((skill) => skill.toLowerCase()));
  const matched = required.filter((skill) => studentKeys.has(skill.toLowerCase()));
  const missing = required.filter((skill) => !studentKeys.has(skill.toLowerCase()));
  const percentage = required.length === 0 ? 100 : Math.round((matched.length / required.length) * 100);
  return { percentage, matched, missing, required };
}

module.exports = {
  SKILLS,
  canonicalize,
  uniqueSkills,
  extractSkillsFromText,
  matchSkills,
};
