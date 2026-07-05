const express = require('express');
const cors = require('cors');
const { scrapeJobs } = require('./scraper');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * Helper function to resolve or build the Upwork search URL.
 * @param {Object} params - Query or Body parameters containing url, q/query, and sort.
 * @returns {string} The formatted target Upwork search URL.
 */
const getTargetUrl = ({ url, q, query, sort }) => {
  if (url) {
    return url;
  }
  const searchTerm = q || query || 'web scraping';
  const sortOrder = sort || 'recency';
  return `https://www.upwork.com/nx/search/jobs/?q=${encodeURIComponent(searchTerm)}&sort=${encodeURIComponent(sortOrder)}`;
};

/**
 * GET /
 * Root health check and API documentation endpoint.
 */
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'online',
    service: 'Upwork Real Browser Scraper API',
    endpoints: {
      health: 'GET /',
      scrapeGet: 'GET /api/scrape?q=keyword&sort=recency (or ?url=UPWORK_URL)',
      scrapePost: 'POST /api/scrape with JSON body: { "q": "keyword", "sort": "recency" } or { "url": "..." }'
    },
    example: `http://localhost:${PORT}/api/scrape?q=javascript`
  });
});

/**
 * GET /api/scrape
 * Scrape jobs via query parameters.
 * Examples:
 *   GET /api/scrape?q=react&sort=recency
 *   GET /api/scrape?url=https://www.upwork.com/nx/search/jobs/?q=python
 */
app.get('/api/scrape', async (req, res) => {
  const targetUrl = getTargetUrl(req.query);
  console.log(`\n[API GET] Received scrape request for URL: ${targetUrl}`);

  try {
    const startTime = Date.now();
    const jobs = await scrapeJobs(targetUrl);
    const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);

    res.status(200).json({
      success: true,
      targetUrl,
      totalJobs: jobs.length,
      durationSeconds: parseFloat(durationSec),
      data: jobs
    });
  } catch (error) {
    console.error('[API GET Error]:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to scrape jobs from Upwork.',
      details: error.message
    });
  }
});

/**
 * POST /api/scrape
 * Scrape jobs via JSON request body.
 * Body Example:
 *   { "q": "data science", "sort": "relevance" }
 *   { "url": "https://www.upwork.com/nx/search/jobs/?q=golang" }
 */
app.post('/api/scrape', async (req, res) => {
  const targetUrl = getTargetUrl(req.body || {});
  console.log(`\n[API POST] Received scrape request for URL: ${targetUrl}`);

  try {
    const startTime = Date.now();
    const jobs = await scrapeJobs(targetUrl);
    const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);

    res.status(200).json({
      success: true,
      targetUrl,
      totalJobs: jobs.length,
      durationSeconds: parseFloat(durationSec),
      data: jobs
    });
  } catch (error) {
    console.error('[API POST Error]:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to scrape jobs from Upwork.',
      details: error.message
    });
  }
});

// Start API Server
app.listen(PORT, () => {
  console.log('====================================================');
  console.log(`🚀 Upwork Scraper API Server running on port ${PORT}`);
  console.log(`🌐 Health check: http://localhost:${PORT}/`);
  console.log(`🔍 Test scrape:  http://localhost:${PORT}/api/scrape?q=web+scraping`);
  console.log('====================================================');
});
