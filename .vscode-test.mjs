import { defineConfig } from '@vscode/test-cli';

// System tests: the bundled extension runs in a real VS Code, on a sample project.
// Unit tests (test/unit) run in plain Node with a mocked vscode module: see .mocharc.json
export default defineConfig({
	files: 'test/system/**/*.test.js',
	workspaceFolder: 'test/system/workspace',
	mocha: { ui: 'tdd', timeout: 60000 }
});
