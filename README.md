# shoot

GitHub Actions checks the Worker build on pull requests to `main`. Pushes to `main` deploy to Cloudflare Workers and verify `https://shoot.hackx64.eu.org/healthz`. You can also select **Run workflow** on `main` in the **Deploy to Cloudflare Workers** workflow.

Set these repository secrets in **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_ACCOUNT_ID`: ID of the account that owns the `hackx64.eu.org` zone and hosts `shoot`.
- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with **Workers Scripts: Edit** for that account and **Zone: Read** and **Workers Routes: Edit** for the `hackx64.eu.org` zone.

Keep `hackx64.eu.org` active in Cloudflare. On the first successful deployment, Cloudflare adds the DNS record and provisions HTTPS for the custom domain. The Worker serves a minimal response at `/` and a health response at `/healthz`.
