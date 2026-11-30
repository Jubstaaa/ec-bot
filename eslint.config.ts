import { node } from '@jubstaa/config/eslint/node'

export default [
    ...node({ tsconfigRootDir: import.meta.dirname }),
    {
        files: ['test/**/*.ts'],
        rules: {
            '@typescript-eslint/no-floating-promises': [
                'error',
                {
                    allowForKnownSafeCalls: [
                        {
                            from: 'package',
                            name: ['test'],
                            package: 'node:test',
                        },
                    ],
                },
            ],
        },
    },
]
