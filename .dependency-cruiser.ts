import type { IConfiguration } from 'dependency-cruiser'

const config: IConfiguration = {
    extends: '@jubstaa/config/dependency-cruiser',
    options: {
        enhancedResolveOptions: {
            conditionNames: ['import', 'node', 'default', 'types'],
            exportsFields: ['exports'],
            extensions: ['.ts', '.js', '.json'],
        },
        exclude: { path: ['^node_modules/'] },
    },
}

export default config
