# shoot

GitHub Actions checks the Worker build on pull requests to `main`. Pushes to `main` deploy to Cloudflare Workers and check `/healthz`. You can also select **Run workflow** on `main` in the **Deploy to Cloudflare Workers** workflow.

Set these repository secrets in **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_ACCOUNT_ID`: ID of the account that hosts `shoot`.
- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with Workers Scripts edit access scoped to that account.

Enable the account's `workers.dev` subdomain in Cloudflare before the first deploy. The Worker serves a minimal response at `/` and a health response at `/healthz`.
