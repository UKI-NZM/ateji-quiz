// @ts-check
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // リトライは CI でも 0。乱数と時計を固定しているので、落ちたら「本当に不具合がある」とみなす。
  // （リトライで緑にすると Flaky を隠してしまうため）
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /mobile\.spec\.js/,
    },
    {
      // スマホ幅（タッチ端末）。過去に実際に起きた不具合の回帰テストを中心に流す。
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      testMatch: /mobile\.spec\.js/,
    },
  ],
  webServer: {
    command: "npm run serve",
    url: "http://127.0.0.1:4173/index.html",
    reuseExistingServer: !process.env.CI,
  },
});
