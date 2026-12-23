# ShipCheck — Website Health Scorecard Actor

Audit up to **100 public websites** in one run for **uptime/TTFB, TLS/SSL expiry, security headers, broken links, SEO & AI readiness (`llms.txt`), and DMARC/SPF/MX email DNS** — returning a structured Grade **A+ to F** scorecard plus printable PDF-ready agency report URLs.

Built and operated by **Creasework** (`hello@creasework.com`).

---

### Monitoring 5–100 Client Sites 24/7 (or Gating CI Deploys)?

Use **ShipCheck** directly for continuous monitoring, Slack/Discord/HMAC alerts, GitHub Actions CI gates, and white-label printable agency reports (**20% off first 3 mo via `FOUNDING20` auto-applied · 2 months free on annual plans**, zero Apify compute overhead):

- **Solo — €7.20/mo** *(reg. €9/mo, `€90/yr`)* — 2 sites, daily checks, 250 audits/mo · [View Solo](https://shipcheck.creasework.com/pricing?ref=apify)
- **Starter — €15.20/mo** *(reg. €19/mo, `€190/yr`)* — 5 sites, hourly checks, 500 CI audits/mo · [View Starter](https://shipcheck.creasework.com/pricing?ref=apify)
- **Pro — €39.20/mo** *(reg. €49/mo, `€490/yr`, Most Popular)* — 25 sites, 15-min checks, 5,000 CI audits/mo · [View Pro](https://shipcheck.creasework.com/pricing?ref=apify)
- **Agency — €119.20/mo** *(reg. €149/mo, `€1,490/yr`)* — 100 sites, 5-min checks, 25,000 CI audits/mo + white-label reports · [View Agency](https://shipcheck.creasework.com/pricing?ref=apify)
- Try the free zero-signup live audit: [shipcheck.creasework.com](https://shipcheck.creasework.com/)

### Gate Every Deploy in GitHub Actions

```yaml
- name: Run ShipCheck Audit
  uses: creasework/shipcheck-action@v1
  with:
    url: https://your-site.com
    api_key: ${{ secrets.SHIPCHECK_KEY }}
    fail_on_critical: 'true'
```

See the official Action: [github.com/creasework/shipcheck-action](https://github.com/creasework/shipcheck-action)

---

## Input

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `urls` | `string[]` | *required* | Up to 100 public URLs or domains to audit. |
| `apiKey` | `string` (secret) | optional | Bring your own `sc_...` key from ShipCheck to use direct subscription credits and bypass Apify Pay-per-Event (`site_audited`) charges. Leave blank to auto-mint a free key (15 audits/mo). |
| `saveReport` | `boolean` | `true` | Save each audit for 30 days and emit a print-ready `report_url`. |
| `failOnCritical` | `boolean` | `false` | Mark the Apify run failed if any site reports `critical_count > 0`. |

## Output Dataset Fields

Each audited URL pushes one row to the default dataset:

```json
{
  "url": "https://example.com/",
  "score": 74,
  "grade": "C",
  "critical_count": 0,
  "warning_count": 6,
  "ssl_days_left": 68,
  "broken_links": 0,
  "security_score": 45,
  "seo_score": 72,
  "dmarc_ok": true,
  "report_url": "https://shipcheck.creasework.com/report/rpt_...",
  "issues": []
}
```

## Billing Guarantee (Pay-per-Event)

When Pay-per-Event (`site_audited`) is enabled and no direct `apiKey` is supplied, the Actor **only charges after a valid numeric scorecard is returned** — failed, unreachable, or blocked URLs are never charged.

## Support

- Email: `hello@creasework.com`
- OpenAPI 3.1: `https://shipcheck.creasework.com/openapi.json`
- Pricing: `https://shipcheck.creasework.com/pricing`

> **Founding Member rate:** 20% off first 3 months auto-applied at checkout via `FOUNDING20`.
