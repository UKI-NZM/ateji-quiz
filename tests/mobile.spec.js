// @ts-check
// スマホ幅（Pixel 7 相当・タッチ端末）で流すテスト。
// コミット c3ae900「スマホでのキーボード・レイアウト不具合を修正」で直した2つの不具合が
// 再発しないことを確かめる回帰テストが中心。
const { test, expect } = require("@playwright/test");
const { openGame, scoutSoloReadings } = require("./helpers");

/** ページ全体に横スクロールが出ていないか */
async function expectNoHorizontalScroll(page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

/** 入力欄と回答ボタンが同じ行に並んでいるか（ボタンが下に折り返されていないか） */
async function expectInputAndButtonOnOneRow(page, inputSel, buttonSel) {
  const input = await page.locator(inputSel).boundingBox();
  const button = await page.locator(buttonSel).boundingBox();
  expect(input).not.toBeNull();
  expect(button).not.toBeNull();
  if (!input || !button) return;
  expect(Math.abs(input.y - button.y)).toBeLessThan(4);
  expect(button.x).toBeGreaterThan(input.x + input.width - 1);
}

for (const width of [320, 412]) {
  test(`幅${width}px：タイトル〜出題画面で横スクロールが出ず、回答ボタンが折り返されない`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openGame(page);
    await expect(page.locator("#titleScreen")).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.locator("#startBtn").click();
    await expect(page.locator("#gameScreen")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectInputAndButtonOnOneRow(page, "#answerInput", "#submitBtn");
  });
}

test("幅320px：対戦画面でも回答ボタンが折り返されない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openGame(page);
  await page.getByRole("button", { name: "⚔️ ふたりで対戦" }).click();
  await page.locator("#startBtn").click();
  await page.locator("#battleStartBtn").click();
  await expectNoHorizontalScroll(page);
  await expectInputAndButtonOnOneRow(page, "#battleAnswerInput", "#battleSubmitBtn");
});

test("タッチ端末では、出題のたびに入力欄へ自動フォーカスしない（キーボードが勝手に開かない）", async ({ page }) => {
  await openGame(page);
  // 前提：このプロジェクトがタッチ端末として認識されていること
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);

  await page.locator("#startBtn").click();
  await expect(page.locator("#answerInput")).not.toBeFocused();
  await scoutSoloReadings(page, 1);
  await page.locator("#nextBtn").click();
  await expect(page.locator("#progressVal")).toHaveText("2/10");
  await expect(page.locator("#answerInput")).not.toBeFocused();
});

test("タップ操作で1問回答できる", async ({ page }) => {
  await openGame(page);
  await page.locator("#startBtn").tap();
  const [reading] = await scoutSoloReadings(page, 1);

  await page.reload();
  await page.locator("#startBtn").tap();
  await page.locator("#answerInput").tap();
  await page.locator("#answerInput").fill(reading);
  await page.locator("#submitBtn").tap();
  await expect(page.locator("#feedback")).toHaveClass(/correct/);
});
