const { connect } = require('puppeteer-real-browser');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const isCloudflareCleared = async (page) => {
  try {
    const title = (await page.title()).toLowerCase();
    if (['just a moment', 'attention required', 'verify you are human', 'cloudflare', 'access denied', '403 forbidden'].some((w) => title.includes(w))) return false;
    return await page.evaluate(() => !document.querySelector('#cf-challenge-running, [id^="cf-challenge"], iframe[src*="challenges.cloudflare.com"]'));
  } catch { return false; }
};

const navigateAndWaitForCloudflare = async (page, url, maxRetries = 30) => {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 1; i <= maxRetries; i++) {
    await delay(3000);
    if (await isCloudflareCleared(page)) return true;
    console.log(`[Attempt ${i}/${maxRetries}] Waiting for Cloudflare challenge to clear...`);
  }
  return false;
};

const findJobElements = async (page) => {
  return await page.evaluate(() => {
    const getTxt = (el, sel) => (el.querySelector(sel) ? el.querySelector(sel).innerText.trim() : 'Not specified');
    const cards = Array.from(document.querySelectorAll('article[data-test="JobTile"], section[data-test="job-tile"], article'));

    return cards.map((card, idx) => {
      const linkEl = card.querySelector('a[data-test="job-title-link"], a[href*="/jobs/"]') || card.querySelector('a');
      const url = linkEl ? linkEl.href : '';
      
      // Extract unique Upwork Job ID for Google Sheets deduplication (~01... or ~02...)
      let jobId = card.getAttribute('data-ev-job-uid') || card.getAttribute('data-job-key') || '';
      if (!jobId && url) {
        const match = url.match(/(~[a-zA-Z0-9]+)/) || url.match(/\/(?:jobs|details)\/([^\/?#]+)/);
        if (match) jobId = match[1];
      }
      if (!jobId) jobId = `unknown-${idx + 1}`;

      let title = getTxt(card, 'a[data-test="job-title-link"], h2, h3, [data-test="job-title"]');
      if (title.toLowerCase().includes('access denied')) title = getTxt(card, 'h2, h3, a') || `Job #${idx + 1}`;

      const description = getTxt(card, '[data-test="job-description-text"], [data-test="up-c-line-clamp"], .job-description, p');
      const skills = Array.from(card.querySelectorAll('[data-test="skill"], [data-test="token"], .air3-token, span.skill-tag')).map((el) => el.innerText.trim());

      return {
        id: idx + 1,
        jobId,
        upworkJobId: jobId,
        url,
        title: title !== 'Not specified' ? title : `Job #${idx + 1}`,
        summarySnippet: description,
        description,
        jobType: getTxt(card, '[data-test="job-type"], [data-test="is-fixed-price"], [data-test="hourly-rate"]'),
        budget: getTxt(card, '[data-test="budget"], [data-test="job-type-and-budget"], [data-test="hourly-rate"], .budget'),
        experienceLevel: getTxt(card, '[data-test="experience-level"]'),
        duration: getTxt(card, '[data-test="duration"], [data-test="workload"]'),
        postedDate: getTxt(card, '[data-test="posted-on"], [data-test="job-pub-time"], .posted-date'),
        skills,
        clientInfo: {
          country: getTxt(card, '[data-test="client-country"], [data-test="client-location"]') || 'Unknown',
          totalSpent: getTxt(card, '[data-test="client-spend"], [data-test="total-spent"]'),
          rating: getTxt(card, '[data-test="client-rating"]') || 'No rating',
          paymentVerified: Boolean(card.querySelector('[data-test="payment-verification-status"], .up-icon-payment-verified'))
        },
        connectsRequired: getTxt(card, '[data-test="connects-to-apply"], [data-test="job-connects"]'),
        proposalsCount: getTxt(card, '[data-test="proposals-tier"], [data-test="proposals"]'),
        scrapedAt: new Date().toISOString()
      };
    });
  });
};

const scrapeJobs = async (searchUrl) => {
  let browser = null;
  try {
    const conn = await connect({
      headless: false, turnstile: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1920,1080'],
      connectOption: { defaultViewport: null }
    });
    browser = conn.browser;
    const page = await browser.newPage();
    if (conn.page && conn.page !== page) await conn.page.close().catch(() => {});

    console.log(`Navigating to ${searchUrl} and bypassing Cloudflare...`);
    if (!(await navigateAndWaitForCloudflare(page, searchUrl))) {
      throw new Error('Could not bypass Cloudflare.');
    }

    const jobs = await findJobElements(page);
    console.log(`Successfully scraped ${jobs.length} jobs.`);
    return jobs;
  } catch (err) {
    console.error('Scraper error:', err.message);
    return [];
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
};

module.exports = { delay, isCloudflareCleared, navigateAndWaitForCloudflare, findJobElements, scrapeJobs };

if (require.main === module) {
  const targetUrl = process.argv[2] || 'https://www.upwork.com/nx/search/jobs/?q=web%20scraping&sort=recency';
  scrapeJobs(targetUrl).then((data) => console.log(JSON.stringify(data, null, 2)));
}
