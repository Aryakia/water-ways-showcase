# Cloudflare Workers static hosting

The independent public atlas was verified at GitHub Pages from 2f1d65c44030e408102fc0f5644bbbc21388182c. The owner created a separate Git-connected Cloudflare Worker named `water-ways-showcase`. This additive configuration serves only the already-reviewed static Next.js export, never the source repository; no Worker code, API, secrets, database, private assets, or other project changes.

## Workers Builds settings
- Git repository: Aryakia/water-ways-showcase, production branch main, root /
- Dashboard Build command: leave blank (Wrangler's checked-in custom build runs `npm test`, which builds and runs the eight release checks). Do not configure a second build unless troubleshooting.
- Deploy command: `npx wrangler deploy`
- Node runtime: `.node-version` pins 22.23.4; leave `NEXT_PUBLIC_BASE_PATH` unset for root hosting.
- Worker name: water-ways-showcase. Only `out/` uploads. The exact existing custom domain waterways.worldenergyflow.com is declared in source; workers.dev and version previews explicitly disabled.

Production custom domain https://waterways.worldenergyflow.com/ was confirmed by the owner and live verification at prior checkpoint. The proposed release pins that exact route to the existing Worker and does not change other DNS, routes or Workers. GitHub Pages remains fallback. Verify both after any explicitly authorized deployment.

Cloudflare's static assets migration/setup and custom-build references: https://developers.cloudflare.com/workers/static-assets/migration-guides/github-pages-to-workers/ and https://developers.cloudflare.com/workers/wrangler/custom-builds/ . This configuration is prepared against documentation and the previously validated root build; prior live Cloudflare domain was confirmed; this candidate is not yet deployed.
