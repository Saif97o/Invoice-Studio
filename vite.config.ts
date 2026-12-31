import {defineConfig} from 'vite'
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1]
const base = process.env.PAGES_BASE || (repo && !repo.endsWith('.github.io') ? '/'+repo+'/' : '/')
export default defineConfig({base,build:{target:'es2022',assetsInlineLimit:0}})
