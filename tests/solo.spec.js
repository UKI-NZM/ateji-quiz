// @ts-check
const { test, expect } = require("@playwright/test");
const { WRONG_ANSWER, openGame, readRevealedReading, scoutSoloReadings } = require("./helpers");

test.describe("タイトル画面", () => {
  test("起動するとタイトル画面が出て、モード切替でスタートボタンの文言が変わる", async ({ page }) => {
    await openGame(page);

    await expect(page.locator("#titleScreen")).toBeVisible();
    await expect(page.locator("#gameScreen")).toBeHidden();
    await expect(page.locator("#startBtn")).toHaveText("▶ スタート");
    await expect(page.locator("#titleBest")).toHaveText("自己最高スコア（おまかせ）: 0点");

    await page.getByRole("button", { name: "⚔️ ふたりで対戦" }).click();
    await expect(page.locator("#startBtn")).toHaveText("⚔️ 対戦設定へ");
    await page.getByRole("button", { name: "🙋 ひとりで遊ぶ" }).click();
    await expect(page.locator("#startBtn")).toHaveText("▶ スタート");
  });

  test("選んだ難易度はリロード後も引き継がれる", async ({ page }) => {
    await openGame(page);
    await page.locator("#diffBar").getByRole("button", { name: "難しい" }).click();
    await expect(page.locator("#diffBar .diffBtn.active")).toHaveText("難しい");

    await page.reload();
    await expect(page.locator("#diffBar .diffBtn.active")).toHaveText("難しい");
    await expect(page.locator("#titleBest")).toHaveText("自己最高スコア（難しい）: 0点");
  });
});

test.describe("ひとりで遊ぶ（10問スコアアタック）", () => {
  test("全問正解で1ラウンド通すと、結果画面に正しい集計が出て最高スコアが保存される", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    const readings = await scoutSoloReadings(page, 10);

    // 同じシードで最初からやり直し、今度は全問正解する
    await page.reload();
    await page.locator("#startBtn").click();
    for (let i = 0; i < 10; i++) {
      await expect(page.locator("#progressVal")).toHaveText(`${i + 1}/10`);
      await page.locator("#answerInput").fill(readings[i]);
      await page.locator("#submitBtn").click();
      await expect(page.locator("#feedback")).toHaveClass(/correct/);
      // 時計を止めているので経過0秒 → 毎問「基本10点＋スピードボーナス5点」で固定
      await expect(page.locator("#feedback")).toContainText("+15点（基本10点＋スピードボーナス5点）");
      await expect(page.locator("#streakVal")).toHaveText(String(i + 1));
      await page.locator("#nextBtn").click();
    }

    await expect(page.locator("#soloResultScreen")).toBeVisible();
    await expect(page.locator("#soloResultTitle")).toHaveText("🏆 最高スコア更新！");
    await expect(page.locator("#soloResultScore")).toHaveText("150点");
    await expect(page.locator("#soloResultDetail")).toHaveText("10問中10問正解／最大連続正解: 10");

    // 最高スコアは localStorage に残り、リロード後のタイトルにも出る
    await page.reload();
    await expect(page.locator("#titleBest")).toHaveText("自己最高スコア（おまかせ）: 150点");
  });

  test("最終問題では「結果を見る」に変わり、記録を下回ったときは更新表示にならない", async ({ page }) => {
    await openGame(page);
    await page.evaluate(() =>
      localStorage.setItem("atejiQuizHighScoresV1", JSON.stringify({ random: 999, easy: 0, normal: 0, hard: 0, extreme: 0 }))
    );
    await page.reload();
    await page.locator("#startBtn").click();
    await scoutSoloReadings(page, 10);
    await expect(page.locator("#nextBtn")).toHaveText("結果を見る →");
    await page.locator("#nextBtn").click();

    await expect(page.locator("#soloResultTitle")).toHaveText("🎉 ラウンド終了！");
    await expect(page.locator("#soloResultScore")).toHaveText("0点");
    await expect(page.locator("#soloResultDetail")).toHaveText("10問中0問正解／最大連続正解: 0");
    await expect(page.locator("#soloResultHighScore")).toHaveText("自己最高スコア（おまかせ）: 999点");
  });

  test("不正解だと正解が表示され、連続正解がリセットされる", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    const readings = await scoutSoloReadings(page, 2);

    await page.reload();
    await page.locator("#startBtn").click();
    await page.locator("#answerInput").fill(readings[0]);
    await page.locator("#submitBtn").click();
    await expect(page.locator("#streakVal")).toHaveText("1");
    await page.locator("#nextBtn").click();

    await page.locator("#answerInput").fill(WRONG_ANSWER);
    await page.locator("#submitBtn").click();
    await expect(page.locator("#feedback")).toHaveClass(/wrong/);
    await expect(page.locator("#feedback")).toContainText("残念、不正解");
    expect(await readRevealedReading(page.locator("#feedback"))).toBe(readings[1]);
    await expect(page.locator("#streakVal")).toHaveText("0");
    await expect(page.locator("#scoreVal")).toHaveText("15");
    // 回答後は入力・ヒントがロックされる（二重回答の防止）
    await expect(page.locator("#answerInput")).toBeDisabled();
    await expect(page.locator("#hintBtn")).toBeDisabled();
  });

  test("回答の入力ルール：前後の空白は許容、カタカナは不正解（仕様どおり）", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    const readings = await scoutSoloReadings(page, 2);

    await page.reload();
    await page.locator("#startBtn").click();
    // 全角スペース・半角スペースで囲んでも正解になる
    await page.locator("#answerInput").fill(`　${readings[0]} `);
    await page.locator("#submitBtn").click();
    await expect(page.locator("#feedback")).toHaveClass(/correct/);
    await page.locator("#nextBtn").click();

    // ひらがなをカタカナに変換した回答は不正解（「カタカナは不正解になります」の注記どおり）
    const katakana = readings[1].replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
    test.skip(katakana === readings[1], "このシードの2問目がひらがなを含まないため検証できない");
    await page.locator("#answerInput").fill(katakana);
    await page.locator("#submitBtn").click();
    await expect(page.locator("#feedback")).toHaveClass(/wrong/);
  });

  test("空欄のまま回答しても判定されない", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    await page.locator("#answerInput").fill("   ");
    await page.locator("#submitBtn").click();
    await expect(page.locator("#feedback")).not.toHaveClass(/show/);
    await expect(page.locator("#answerInput")).toBeEnabled();
    await expect(page.locator("#nextBtn")).toBeHidden();
  });

  test("ヒントは3段階で、使って正解するとスピードボーナスなしの5点になる", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    const [reading] = await scoutSoloReadings(page, 1);

    await page.reload();
    await page.locator("#startBtn").click();
    const hints = page.locator("#hintArea .hintChip");
    await page.locator("#hintBtn").click();
    await expect(hints).toHaveCount(1);
    await expect(hints.nth(0)).toContainText("カテゴリ: ");
    await page.locator("#hintBtn").click();
    await expect(hints.nth(1)).toHaveText(`文字数: ${Array.from(reading).length}文字`);
    await page.locator("#hintBtn").click();
    await expect(hints.nth(2)).toHaveText(`最初の1文字: 「${Array.from(reading)[0]}」`);
    await expect(page.locator("#hintBtn")).toBeDisabled();

    await page.locator("#answerInput").fill(reading);
    await page.locator("#submitBtn").click();
    await expect(page.locator("#feedback")).toContainText("+5点");
    await expect(page.locator("#feedback")).not.toContainText("スピードボーナス");
    await expect(page.locator("#scoreVal")).toHaveText("5");
  });

  test("回答が遅いほどスピードボーナスが減る（時計を進めて境界値を確認）", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    const readings = await scoutSoloReadings(page, 4);

    await page.reload();
    await page.locator("#startBtn").click();
    // 仕様：5秒以内+5／10秒以内+3／20秒以内+1／それ以上+0。境界のちょうど上の値で確認する
    const cases = [
      { waitMs: 5_000, gained: "+15点" },
      { waitMs: 5_100, gained: "+13点" },
      { waitMs: 10_100, gained: "+11点" },
      { waitMs: 20_100, gained: "+10点" },
    ];
    for (let i = 0; i < cases.length; i++) {
      await page.clock.runFor(cases[i].waitMs);
      await page.locator("#answerInput").fill(readings[i]);
      await page.locator("#submitBtn").click();
      await expect(page.locator("#feedback")).toContainText(cases[i].gained);
      await page.locator("#nextBtn").click();
    }
  });

  test("ゲーム途中でタイトルに戻り、もう一度始めるとスコアが0から始まる", async ({ page }) => {
    await openGame(page);
    await page.locator("#startBtn").click();
    const [reading] = await scoutSoloReadings(page, 1);
    await page.reload();
    await page.locator("#startBtn").click();
    await page.locator("#answerInput").fill(reading);
    await page.locator("#submitBtn").click();
    await expect(page.locator("#scoreVal")).not.toHaveText("0");

    await page.locator("#backToTitleBtn").click();
    await expect(page.locator("#titleScreen")).toBeVisible();
    await page.locator("#startBtn").click();
    await expect(page.locator("#scoreVal")).toHaveText("0");
    await expect(page.locator("#streakVal")).toHaveText("0");
    await expect(page.locator("#progressVal")).toHaveText("1/10");
  });
});
