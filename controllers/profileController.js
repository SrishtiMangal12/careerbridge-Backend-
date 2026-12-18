const profileService = require('../services/profileService');
const { AppError } = require('../utils/errors');
const { asyncHandler } = require('../utils/asyncHandler');
const { send } = require('../utils/response');
const { resolveStoredFile, safeDownloadName } = require('../middleware/upload');

module.exports = {
  get: asyncHandler(async (req, res) => send(res, await profileService.getProfile(req.user._id), 'Profile loaded.')),
  update: asyncHandler(async (req, res) => send(res, await profileService.updateProfile(req.user._id, req.validated.body), 'Profile updated.')),
  photo: asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('Choose an image to upload.', 400);
    return send(res, await profileService.savePhoto(req.user._id, req.file), 'Profile photo updated.');
  }),
  resume: asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('Choose a resume to upload.', 400);
    return send(res, await profileService.saveResume(req.user._id, req.file), 'Resume uploaded.');
  }),
  downloadResume: asyncHandler(async (req, res, next) => {
    const { profile } = await profileService.getOwnedProfile(req.user._id);
    const file = resolveStoredFile('resumes', profile.resume?.storedName);
    if (!file) throw new AppError('Resume not found.', 404);
    return res.download(file, safeDownloadName(profile.resume.originalName, 'resume'), (error) => {
      if (error) next(error);
    });
  }),
  deleteResume: asyncHandler(async (req, res) => send(res, await profileService.deleteResume(req.user._id), 'Resume removed.')),
  extractSkills: asyncHandler(async (req, res) => send(res, await profileService.extractResumeSkills(req.user._id), 'Resume skills extracted.')),
  acceptSkills: asyncHandler(async (req, res) => send(
    res,
    await profileService.acceptSkills(req.user._id, req.validated.body.skills),
    'Skills added to your profile.'
  )),
  dismissSuggestions: asyncHandler(async (req, res) => send(res, await profileService.dismissSuggestions(req.user._id), 'Suggestions dismissed.')),
};