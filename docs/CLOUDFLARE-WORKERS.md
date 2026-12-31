# Cloudflare Workers static hosting

The independent public atlas was verified at GitHub Pages from 2f1d65c44030e408102fc0f5644bbbc21388182c. The owner created a separate Git-connected Cloudflare Worker named `water-ways-showcase`. This additive configuration serves only the already-reviewed static Next.js export, never the source repository; no Worker code, API, secrets, database, private assets, or other project changes.

## Workers Builds settings
- Git repository: Aryakia/water-ways-showcase, production branch main, root /
- Dashboard Build command: leave blank (Wrangler's checked-in custom build runs `npm test`, which builds and runs the eight release checks). Do not configure a second build unless troubleshooting.
- Deploy command: `npx wrangler deploy`
- Node runtime: `.node-version` pins 22.23.4; leave `NEXT_PUBLIC_BASE_PATH` unset for root hosting.
- Worker name: water-ways-showcase. Only `out/` uploads. No custom domain declared in source yet.

Confirm Cloudflare deployment success and open its workers.dev URL. Only after verifying the site, in Settings → Domains & Routes → Add → Custom Domain select the unused owner-controlled subdomain `waterways.worldenergyflow.com`. Do not change other DNS or Workers. GitHub Pages remains usable while the separate host is verified.

Cloudflare's static assets migration/setup and custom-build references: https://developers.cloudflare.com/workers/static-assets/migration-guides/github-pages-to-workers/ and https://developers.cloudflare.com/workers/wrangler/custom-builds/ . This configuration is prepared against documentation and the previously validated root build; live Cloudflare build and domain remain unverified until owner dashboard evidence or a live hostname confirms them.
