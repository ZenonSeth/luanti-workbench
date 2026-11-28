/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

export default getViteConfig({
	test: {
		projects: [
			{
				extends: true,
				test: { name: 'site', include: ['src/**/*.test.ts'] },
			},
			{
				test: {
					name: 'packages',
					include: ['packages/*/src/**/*.test.ts'],
				},
			},
		],
	},
});
