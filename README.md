# QA

[Open the board](https://saad2201.github.io/QA/) · [Refresh and deployment logs](https://github.com/Saad2201/QA/actions/workflows/qa.yml)

The public site lists software testing roles in India. Open **Private tracker** to create a passphrase and save a status, an application timeline or a note locally. Unlock it on return to see your filtered lists. Applied, Interview, Offer and Rejected appear only in Applied. NA roles appear only in NA. Choose Not applied or Saved to return a job to its current listing category. Backups are encrypted. Restore into an empty browser using the same passphrase. There is no password reset, server-side tracker, or automatic device sync. Backups must stay out of Git.

## Refreshes

The default branch workflow runs on changes to the code or site, on manual dispatch, and at 02:47, 08:47, 14:47 and 20:47 IST. GitHub may delay scheduled runs. Select **Settings → Pages → Source → GitHub Actions**. To run immediately, use **Actions → QA jobs → Run workflow** on main. The button on the site reloads the published JSON.

The source configuration in `scripts/boards.json` lists employer boards to try. Empty, blocked and unavailable sources appear in the refresh report. The script reads Greenhouse, Lever and Ashby public job feeds, filters full descriptions, checks role URLs, and only stores public fields. Matches use a junior manual QA profile with basic API/SQL and beginner Playwright. Review the employer's description before applying. Geography is based on job locations. Locations outside Karnataka appear separately. Published and first-seen dates differ. No automated application or sign-in is used.

Only supported ATS jobs can be refreshed automatically. Other initial links retain their individual check dates. Previous jobs are retained on outages. A tracked role can be archived after at least 24 hours missing from successful feed checks plus a 404 or 410. One failed feed will not erase jobs. If all fail, the workflow fails and the previous site remains. The GitHub Actions token commits only `site/jobs.json` on successful refresh. No additional tokens or API keys are needed.

## Development

Use Node 24. Run `node scripts/test.mjs` and `node --check site/board.js`. Use `node scripts/refresh.mjs` to fetch real listings. Serve the site folder on localhost or HTTPS for Web Crypto. Never commit private notes, credentials, backup files or application history.

## Application checks

**Actions → Inspect application pages → Run workflow** opens supported employer pages in clean Chrome profiles. It reports visible status and form signals for manual review. It cannot submit forms, change tracker data or edit the job list. A blank response, an access challenge or a sign-in prompt leaves availability uncertain.

The December review keeps November 2026 listings out of open results until a role-specific form has been verified. Record the verification day in `formVerified` on that job and restore the appropriate stage on review. Keep the original ID. The scheduled refresh cannot use the first-seen date as evidence of a new posting.
