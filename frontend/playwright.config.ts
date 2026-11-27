import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'./e2e',workers:1,timeout:90000,use:{baseURL:process.env.ARENA_TEST_URL||'http://127.0.0.1:5173',channel:process.env.PLAYWRIGHT_CHANNEL||undefined,headless:true,trace:'retain-on-failure'}})
