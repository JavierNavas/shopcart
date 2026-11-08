import { defineConfig, devices } from "@playwright/test"

// Corre en el perfil e2e de Docker: ver scripts/pruebas.sh.
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  fullyParallel: true,
  // Cada navegador consume memoria de Docker, compartida con SQL Server.
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "movil", use: { ...devices["Pixel 7"] }, grep: /@humo/ },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      grep: /@humo|@sesion/,
    },
  ],
})
