# Production deployment

Game Shelf runs at [game.shelfs.workers.dev](https://game.shelfs.workers.dev/). The existing Cloudflare Worker is named **game** and uses the D1 binding **DB**.

## Release a change

1. Open a pull request and check the GitHub Actions test result.
2. Merge to **main**. Cloudflare Workers Builds starts automatically, runs **npm test**, then deploys with **npx wrangler deploy** if the tests pass.
3. In Cloudflare, open **Workers & Pages → game → Deployments**. Match the deployed commit to the commit on GitHub. Open the shelf and check the affected game.

## If a release fails

Open the build log and look for the first failed command. Fix it in the repository and push the correction to **main**. A failed test stops that build before deployment. For an urgent rollback, use the existing Worker's deployment history, then revert the corresponding change in GitHub so the next push preserves the fix.
