export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'header-max-length': [2, 'always', 72],
    'scope-enum': [2, 'always', ['sim', 'render', 'input', 'audio', 'ui', 'api', 'mocks', 'e2e', 'config', 'assets', 'deps']],
  },
};
