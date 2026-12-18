module.exports = {
  testEnvironment: 'node',
  maxWorkers: 1,
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  testTimeout: 120000,
  forceExit: true,
  clearMocks: true,
};
