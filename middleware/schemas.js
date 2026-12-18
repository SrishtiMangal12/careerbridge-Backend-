const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid record ID.');
const emptyObject = z.object({});

function requestSchema(body = emptyObject, query = emptyObject.passthrough(), params = emptyObject.passthrough()) {
  return z.object({ body, query, params });
}

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).passthrough();

const authSchemas = {
  register: requestSchema(z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
    phone: z.string().trim().max(30).optional(),
  })),
  login: requestSchema(z.object({ email: z.string().trim().email(), password: z.string().min(1).max(128) })),
  email: requestSchema(z.object({ email: z.string().trim().email() })),
  resetPassword: requestSchema(z.object({ token: z.string().min(32), password: z.string().min(8).max(128) })),
  changePassword: requestSchema(z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })),
  preferences: requestSchema(z.object({
    emailOpportunities: z.boolean().optional(),
    emailReminders: z.boolean().optional(),
    emailApplications: z.boolean().optional(),
    emailAssessments: z.boolean().optional(),
  }).strict()),
};

const projectSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  link: z.string().max(500).optional(),
  technologies: z.array(z.string().trim().max(80)).max(30).optional(),
});
const certificationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  issuer: z.string().max(120).optional(),
  year: z.coerce.number().int().min(1950).max(2100).optional(),
  link: z.string().max(500).optional(),
});
const profileBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  enrollmentNumber: z.string().trim().max(80).optional(),
  college: z.string().trim().max(160).optional(),
  course: z.string().trim().max(100).optional(),
  branch: z.string().trim().max(100).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  graduationYear: z.coerce.number().int().min(2000).max(2100).optional(),
  activeBacklogs: z.coerce.number().int().min(0).optional(),
  totalBacklogs: z.coerce.number().int().min(0).optional(),
  technicalSkills: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  softSkills: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  projects: z.array(projectSchema).max(50).optional(),
  certifications: z.array(certificationSchema).max(50).optional(),
  linkedin: z.string().trim().max(500).optional(),
  github: z.string().trim().max(500).optional(),
  portfolio: z.string().trim().max(500).optional(),
}).strict();

const companyBody = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.enum(['MNC', 'Indian IT Company', 'Startup', 'Product-Based Company', 'Software Development Company']).optional(),
  industry: z.string().max(120).optional(),
  website: z.string().max(500).optional(),
  description: z.string().max(4000).optional(),
  location: z.string().max(160).optional(),
  contactName: z.string().max(120).optional(),
  contactEmail: z.string().email().or(z.literal('')).optional(),
  contactPhone: z.string().max(30).optional(),
  logo: z.string().max(500).optional(),
}).strict();

const opportunityBody = z.object({
  company: objectId,
  title: z.string().trim().min(1).max(140),
  description: z.string().max(8000).optional(),
  type: z.enum(['placement', 'internship']),
  location: z.string().max(160).optional(),
  workMode: z.enum(['onsite', 'remote', 'hybrid']).optional(),
  packageCTC: z.coerce.number().min(0).optional().nullable(),
  stipend: z.coerce.number().min(0).optional().nullable(),
  requiredSkills: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  eligibleCourses: z.array(z.string().trim().max(100)).max(100).optional(),
  eligibleBranches: z.array(z.string().trim().max(100)).max(100).optional(),
  maxActiveBacklogs: z.coerce.number().int().min(0).optional().nullable(),
  graduationYears: z.array(z.coerce.number().int().min(2000).max(2100)).max(20).optional(),
  deadline: z.coerce.date(),
  vacancies: z.coerce.number().int().min(1).max(100000).optional(),
  selectionProcess: z.string().max(2000).optional(),
  additionalCriteria: z.string().max(2000).optional(),
  status: z.enum(['draft', 'published', 'closed']).optional(),
}).strict();

const roundSchema = z.object({
  key: z.enum(['aptitude', 'verbal', 'technical']),
  title: z.string().trim().min(1).max(120),
  category: z.enum(['aptitude', 'verbal', 'technical']),
  questionCount: z.coerce.number().int().min(1).max(50),
  durationMinutes: z.coerce.number().int().min(1).max(180),
  passingPercentage: z.coerce.number().min(1).max(100),
  questionIds: z.array(objectId).max(100).optional(),
});
const assessmentBody = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().max(4000).optional(),
  targetRoles: z.array(z.string().trim().max(120)).max(100).optional(),
  targetSkills: z.array(z.string().trim().max(80)).max(100).optional(),
  rounds: z.array(roundSchema).length(3),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).optional(),
  retakeLimit: z.coerce.number().int().min(1).max(10).optional(),
  isActive: z.boolean().optional(),
}).strict();

function enforceRoundOrder(assessment, context) {
  if (!assessment.rounds) return;
  const required = ['aptitude', 'verbal', 'technical'];
  assessment.rounds.forEach((round, index) => {
    if (round.key !== required[index] || round.category !== required[index]) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rounds', index],
        message: 'Rounds must be ordered aptitude, verbal, then technical.',
      });
    }
  });
}
const questionBody = z.object({
  text: z.string().trim().min(1).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).length(4),
  correctIndex: z.coerce.number().int().min(0).max(3),
  explanation: z.string().max(2000).optional(),
  category: z.enum(['aptitude', 'verbal', 'technical']),
  topic: z.string().trim().min(1).max(120),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  marks: z.coerce.number().int().min(1).max(10).optional(),
  isActive: z.boolean().optional(),
}).strict();

const schemas = {
  auth: authSchemas,
  profile: requestSchema(profileBody),
  skills: requestSchema(z.object({ skills: z.array(z.string().trim().min(1).max(80)).max(100) }).strict()),
  company: requestSchema(companyBody),
  companyUpdate: requestSchema(companyBody.partial()),
  opportunity: requestSchema(opportunityBody),
  opportunityUpdate: requestSchema(opportunityBody.partial()),
  opportunityStatus: requestSchema(z.object({ status: z.enum(['draft', 'published', 'closed']) }).strict()),
  drive: requestSchema(z.object({
    title: z.string().trim().min(1).max(140),
    company: objectId,
    season: z.string().trim().min(1).max(80),
    description: z.string().max(4000).optional(),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    status: z.enum(['planned', 'active', 'completed']).optional(),
    opportunities: z.array(objectId).optional(),
  }).strict()),
  driveUpdate: requestSchema(z.object({
    title: z.string().trim().min(1).max(140).optional(),
    company: objectId.optional(),
    season: z.string().trim().min(1).max(80).optional(),
    description: z.string().max(4000).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    status: z.enum(['planned', 'active', 'completed']).optional(),
    opportunities: z.array(objectId).optional(),
  }).strict()),
  application: requestSchema(z.object({ opportunityId: objectId }).strict()),
  applicationStatus: requestSchema(z.object({
    status: z.enum(['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected']),
    remarks: z.string().max(2000).optional(),
  }).strict()),
  bulkShortlist: requestSchema(z.object({ ids: z.array(objectId).min(1).max(100), remarks: z.string().max(2000).optional() }).strict()),
  studentActive: requestSchema(z.object({ isActive: z.boolean() }).strict()),
  assessment: requestSchema(assessmentBody.superRefine(enforceRoundOrder)),
  assessmentUpdate: requestSchema(assessmentBody.partial().superRefine(enforceRoundOrder)),
  question: requestSchema(questionBody),
  questionUpdate: requestSchema(questionBody.partial()),
  answer: requestSchema(z.object({
    answers: z.array(z.object({ questionId: objectId, selectedIndex: z.coerce.number().int().min(0).max(3).nullable() })).max(50),
  }).strict()),
  interviewProgress: requestSchema(z.object({ completed: z.boolean() }).strict()),
  chat: requestSchema(z.object({ message: z.string().trim().min(1).max(4000) }).strict()),
  idParam: requestSchema(emptyObject, emptyObject.passthrough(), z.object({ id: objectId }).passthrough()),
  assessmentParam: requestSchema(emptyObject, emptyObject.passthrough(), z.object({ assessmentId: objectId, roundKey: z.enum(['aptitude', 'verbal', 'technical']) }).passthrough()),
  genericQuery: requestSchema(emptyObject, pageQuery.extend({
    q: z.string().max(160).optional(),
    category: z.enum(['MNC', 'Indian IT Company', 'Startup', 'Product-Based Company', 'Software Development Company']).optional(),
  }).passthrough()),
  listQuery: requestSchema(emptyObject, pageQuery.extend({
    q: z.string().max(160).optional(),
    category: z.enum(['aptitude', 'verbal', 'technical']).optional(),
    topic: z.string().max(120).optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    status: z.string().max(40).optional(),
    branch: z.string().max(100).optional(),
    course: z.string().max(100).optional(),
    active: z.enum(['true', 'false']).optional(),
    type: z.enum(['placement', 'internship']).optional(),
  }).passthrough()),
};

module.exports = { schemas, requestSchema, objectId };