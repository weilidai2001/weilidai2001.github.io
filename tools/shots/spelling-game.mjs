// Spelling Practice: pick a school year, then four spellings per word, one right. The word
// lists are on the page as window.WORD_POOLS, which is how the right spelling is found.
const YEAR = 'Year 3';
const blur = (page) => page.evaluate(() => document.activeElement && document.activeElement.blur());

// The correct spelling among the choices on screen.
const rightSpelling = (page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll('#choices .choice')].map((b) => b.dataset.spelling);
    for (const pool of Object.values(window.WORD_POOLS)) {
      for (const w of pool.words) {
        if (w.choices.length === shown.length && w.choices.every((c) => shown.includes(c))) return w.word;
      }
    }
    throw new Error(`no word with choices ${shown.join(', ')}`);
  });

const choice = (page, spelling) => page.locator(`#choices .choice[data-spelling="${spelling}"]`);

export default async function shoot({ url, newPage, snap }) {
  const page = await newPage();
  await page.goto(url);
  await page.waitForSelector('#levels .choice');
  await page.click(`#levels .choice:has-text("${YEAR}")`);

  // Three words right, so the batch is under way.
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('#choices .choice:not([disabled])');
    await choice(page, await rightSpelling(page)).click();
    await page.click('#next');
  }
  await page.waitForSelector('#choices .choice:not([disabled])');
  await blur(page);
  await snap(page, 'Four spellings of a word: tap the right one');

  // A wrong pick: the right spelling is ticked, the pick crossed.
  const right = await rightSpelling(page);
  const wrong = await page
    .locator('#choices .choice')
    .evaluateAll((buttons, right) => buttons.map((b) => b.dataset.spelling).find((s) => s !== right), right);
  await choice(page, wrong).click();
  await page.waitForSelector('#choices .choice.is-correct');
  await blur(page);
  await snap(page, 'A wrong pick shows the right spelling');

  const start = await newPage();
  await start.goto(url);
  await start.waitForSelector('#levels .choice');
  await blur(start);
  await snap(start, 'Words for each school year, Reception to Year 7');
}
