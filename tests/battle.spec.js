// @ts-check
const { test, expect } = require("@playwright/test");
const { WRONG_ANSWER, openGame, scoutBattleReadings } = require("./helpers");

async function goToBattleSetup(page) {
  await page.getByRole("button", { name: "⚔️ ふたりで対戦" }).click();
  await page.locator("#startBtn").click();
  await expect(page.locator("#battleSetupScreen")).toBeVisible();
}

test.describe("ふたりで対戦", () => {
  test("問題数勝負（5問）：交互にターンが回り、正解数の多いプレイヤー1が勝つ", async ({ page }) => {
    await openGame(page);
    await goToBattleSetup(page);
    await page.locator("#battleStartBtn").click();
    const readings = await scoutBattleReadings(page, 10);

    await page.reload();
    await goToBattleSetup(page);
    await page.locator("#battleStartBtn").click();
    for (let turn = 0; turn < 10; turn++) {
      const player = turn % 2 === 0 ? 1 : 2;
      await expect(page.locator("#turnBanner")).toHaveText(`プレイヤー${player}のターン`);
      await expect(page.locator("#battleProgress")).toHaveText(`のこり ${10 - turn} ターン（1人あたり 5問）`);
      // プレイヤー1は全問正解、プレイヤー2は全問不正解
      await page.locator("#battleAnswerInput").fill(player === 1 ? readings[turn] : WRONG_ANSWER);
      await page.locator("#battleSubmitBtn").click();
      await page.locator("#battleNextBtn").click();
    }

    await expect(page.locator("#resultScreen")).toBeVisible();
    await expect(page.locator("#resultTitle")).toHaveText("🏆 プレイヤー1の勝ち！");
    await expect(page.locator("#resultP1Num")).toHaveText("5");
    await expect(page.locator("#resultP2Num")).toHaveText("0");
  });

  test("問題数のプリセットを変えると、合計ターン数に反映される", async ({ page }) => {
    await openGame(page);
    await goToBattleSetup(page);
    await page.getByRole("button", { name: "15問" }).click();
    await page.locator("#battleStartBtn").click();
    await expect(page.locator("#battleProgress")).toHaveText("のこり 30 ターン（1人あたり 15問）");
  });

  test("時間制限勝負（60秒）：時間切れで結果画面に移り、同点なら引き分け", async ({ page }) => {
    await openGame(page);
    await goToBattleSetup(page);
    await page.getByRole("button", { name: "時間制限勝負" }).click();
    await expect(page.locator("#timePresetRow")).toBeVisible();
    await expect(page.locator("#countPresetRow")).toBeHidden();
    await page.locator("#battleStartBtn").click();
    await expect(page.locator("#battleProgress")).toHaveText("試合の残り時間: 60秒");

    // 実時間で60秒待たずに、止めた時計を進めて時間切れを再現する
    await page.clock.runFor(30_000);
    await expect(page.locator("#battleProgress")).toHaveText("試合の残り時間: 30秒");
    await page.clock.runFor(30_000);

    await expect(page.locator("#resultScreen")).toBeVisible();
    await expect(page.locator("#resultTitle")).toHaveText("🤝 引き分け！");
    await expect(page.locator("#resultP1Num")).toHaveText("0");
    await expect(page.locator("#resultP2Num")).toHaveText("0");
  });

  test("対戦を途中でやめてタイトルに戻ると、制限時間のタイマーも止まる", async ({ page }) => {
    await openGame(page);
    await goToBattleSetup(page);
    await page.getByRole("button", { name: "時間制限勝負" }).click();
    await page.locator("#battleStartBtn").click();
    await page.locator("#battleQuitBtn").click();
    await expect(page.locator("#titleScreen")).toBeVisible();

    // タイマーが残っていると、時間切れの瞬間に結果画面へ勝手に飛んでしまう
    await page.clock.runFor(70_000);
    await expect(page.locator("#titleScreen")).toBeVisible();
    await expect(page.locator("#resultScreen")).toBeHidden();
  });
});
