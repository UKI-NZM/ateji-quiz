// E2E テスト共通の下ごしらえ。
//
// このゲームは「出題する言葉」も「当て字の漢字」も Math.random で毎回変わる。
// そのままだとテストが正解を知りようがなく、結果も実行ごとに変わってしまう（＝Flaky）。
// そこでゲーム本体（index.html）には一切手を入れず、テスト側で次の2つを固定する：
//   1. Math.random をシード付きの疑似乱数に差し替える → 同じシードなら毎回同じ問題が出る
//   2. Playwright の clock で時計を止める → スピードボーナスや制限時間が実行速度に左右されない

const WRONG_ANSWER = "x"; // ひらがなでないので、どの問題の正解とも一致しない

/**
 * シード固定の乱数と止めた時計を仕込んでから、ゲームを開く。
 * addInitScript はリロードのたびに再実行されるので、reload すると同じ問題列が最初から再生される。
 */
async function openGame(page, { seed = 20261022 } = {}) {
  await page.addInitScript((s) => {
    // mulberry32：軽量で再現性のある疑似乱数
    let a = s >>> 0;
    Math.random = function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, seed);
  // install() だけだと偽の時計は実時間どおりに進み続ける（＝遅いマシンでは
  // スピードボーナスが減ってテストが落ちる）。pauseAt で完全に止め、進めたいときだけ runFor で進める。
  // 停止状態はリロード後も保たれることを確認済み。
  await page.clock.install({ time: new Date("2026-01-01T09:00:00+09:00") });
  await page.goto("/index.html");
  await page.clock.pauseAt(new Date("2026-01-01T09:01:00+09:00"));
}

/** 不正解時のフィードバック「…（読み: りんご）でした。」から正解の読みを取り出す */
async function readRevealedReading(feedback) {
  const text = await feedback.innerText();
  const m = text.match(/読み: (.+?)）/);
  if (!m) throw new Error("フィードバックから正解の読みを取得できませんでした: " + text);
  return m[1];
}

/**
 * 「下見」用：わざと全問まちがえて、このシードで出る問題の読みを順番に集める。
 * 同じシードでリロードすれば同じ順に出題されるので、本番の周回で正解を入力できる。
 * （回答の正誤は乱数の消費に影響しないので、下見と本番で問題列はずれない）
 */
async function scoutSoloReadings(page, count) {
  const readings = [];
  for (let i = 0; i < count; i++) {
    await page.locator("#answerInput").fill(WRONG_ANSWER);
    await page.locator("#submitBtn").click();
    readings.push(await readRevealedReading(page.locator("#feedback")));
    if (i < count - 1) await page.locator("#nextBtn").click();
  }
  return readings;
}

async function scoutBattleReadings(page, count) {
  const readings = [];
  for (let i = 0; i < count; i++) {
    await page.locator("#battleAnswerInput").fill(WRONG_ANSWER);
    await page.locator("#battleSubmitBtn").click();
    readings.push(await readRevealedReading(page.locator("#battleFeedback")));
    if (i < count - 1) await page.locator("#battleNextBtn").click();
  }
  return readings;
}

module.exports = { WRONG_ANSWER, openGame, readRevealedReading, scoutSoloReadings, scoutBattleReadings };
