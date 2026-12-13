// Learn Chinese Characters: a first visit opens straight on lesson 1's first teaching card.
// Teaching cards and questions alternate; questions start with two answers and grow to four
// as more meanings have been taught. Answers are found by remembering what each teaching card
// said, so nothing here depends on how progress is saved.
const blur = (page) => page.evaluate(() => document.activeElement && document.activeElement.blur());

export default async function shoot({ url, newPage, snap }) {
  // Hero: the first card of a words lesson, which shows the characters the word is made of.
  const page = await newPage();
  page.on('dialog', (d) => d.accept()); // "discard the unfinished session?" when switching lesson
  await page.goto(url);
  await page.waitForSelector('#card-teach:not([hidden]) #teach-glyph:not(:empty)');
  await page.click('#practice-pause'); // "Lessons"
  await page.click('#lessons-list .lesson-button:has-text("Words: nature")');
  await page.waitForSelector('#card-teach:not([hidden]) #teach-segments:not([hidden]) li');
  await blur(page);
  // e.g. "Fire and mountain make the word volcano"
  const parts = await page.locator('#teach-segments .seg-meaning').allTextContents();
  const word = await page.textContent('#teach-gloss');
  let caption = `${parts.join(' and ')} make the word ${word}`;
  caption = caption[0].toUpperCase() + caption.slice(1);
  await snap(page, caption.length <= 50 ? caption : 'Characters you know join up to make words');

  // Lesson 1 from the start, answering everything right, until a question has four answers.
  const learner = await newPage();
  await learner.goto(url);
  const meaning = {};
  for (let step = 0; step < 40; step++) {
    await learner.waitForSelector('#card-teach:not([hidden]), #card-question:not([hidden])');
    if (await learner.isVisible('#card-teach')) {
      const glyph = await learner.textContent('#teach-glyph');
      meaning[glyph] = await learner.textContent('#teach-gloss');
      await learner.click('#teach-continue');
      continue;
    }
    const glyph = await learner.textContent('#question-glyph');
    const options = learner.locator('#options .option .label');
    const count = await options.count();
    const right = meaning[glyph]
      ? learner.locator('#options .option').filter({ has: learner.getByText(meaning[glyph], { exact: true }) })
      : learner.locator('#options .option').first();
    if (count >= 4 || step === 39) {
      await blur(learner);
      await snap(learner, 'Pick what this character means');
      await right.click();
      await learner.waitForSelector('#feedback:not([hidden])');
      await blur(learner);
      await snap(learner, 'Right answer marked, with how to say it');
      return;
    }
    await right.click();
    await learner.click('#question-next');
  }
  throw new Error('never reached a question');
}
