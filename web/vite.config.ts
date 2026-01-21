import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import glsl from 'vite-plugin-glsl'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    glsl()
  ],
  // For GitHub Pages deployment:
  // Set base to '/<repository-name>/' if deploying to https://username.github.io/repository-name/
  // Set base to '/' if deploying to a custom domain or https://username.github.io/
  base: process.env.GITHUB_PAGES ? '/spacescape/' : '/',
})
