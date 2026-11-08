import { defineConfig, devices } from "@playwright/test"

// Capturas del README, aparte de las pruebas: `scripts/capturas.sh`.
export default defineConfig({
  testDir: "./capturas",
  forbidOnly: true,
  workers: 1,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], baseURL: "http://localhost" },
})
