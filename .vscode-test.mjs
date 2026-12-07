import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
	// unit tests (test/unit) run in plain Node with a mocked vscode module
	files: 'test/*.test.js',
});
