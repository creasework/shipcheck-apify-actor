'use strict';
// ShipCheck Apify Actor (Creasework — https://shipcheck.creasework.com).
// Audits website URLs via POST /v1/audit (Uptime, SSL/TLS, Security Headers, Broken Links, SEO/llms.txt, DMARC/SPF/MX).

const { Actor, log } = require('apify');

const BASE_URL = (process.env.SHIPCHECK_BASE_URL || 'https://shipcheck.creasework.com').replace(/\/+$/, '');
const UPGRADE_STARTER = `${BASE_URL}/buy/instant?pack=starter_monthly&ref=apify`;
const UPGRADE_PRO = `${BASE_URL}/buy/instant?pack=pro_monthly&ref=apify`;
const UPGRADE_AGENCY = `${BASE_URL}/buy/instant?pack=agency_monthly&ref=apify`;

async function postJson(url, body, headers = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { res, data, text };
}

async function mintFreeKey() {
  const { res, data } = await postJson(`${BASE_URL}/v1/keys/free`, { ref: 'apify' });
  if (!res.ok || !data?.api_key) {
    const err = data?.error || `HTTP ${res.status}`;
    throw new Error(`Could not mint free ShipCheck key (${err}). Supply your own apiKey from ${BASE_URL}/pricing (Starter €19/mo: ${UPGRADE_STARTER} · Pro €49/mo: ${UPGRADE_PRO}).`);
  }
  log.info('Minted free ShipCheck API key (10 audits/month). For high-volume or 24/7 monitoring, subscribe at https://shipcheck.creasework.com/pricing');
  return data.api_key;
}

function mapAuditRow(inputUrl, data) {
  const pillars = data.pillars || {};
  const checks = data.checks || {};
  const brokenLinks = checks.broken_links?.broken_count ?? pillars.links?.meta?.broken ?? 0;
  const securityScore = typeof pillars.headers?.score === 'number' ? pillars.headers.score : null;
  const seoScore = typeof pillars.seo?.score === 'number' ? pillars.seo.score : null;
  const dmarcOk = typeof checks.dns?.dmarc === 'boolean'
    ? checks.dns.dmarc
    : Array.isArray(pillars.dns?.items)
      ? pillars.dns.items.some(i => i.id === 'dmarc' && i.status === 'pass')
      : null;

  return {
    url: data.url || inputUrl,
    score: data.score,
    grade: data.grade,
    critical_count: Number(data.critical_count ?? 0),
    warning_count: Number(data.warning_count ?? 0),
    ssl_days_left: data.ssl_days_left ?? checks.tls?.days_remaining ?? null,
    broken_links: Number(brokenLinks),
    security_score: securityScore,
    seo_score: seoScore,
    dmarc_ok: dmarcOk,
    report_url: data.report_url || null,
    issues: Array.isArray(data.issues) ? data.issues : [],
  };
}

async function runAuditBatch(input, deps = {}) {
  const urls = Array.isArray(input?.urls)
    ? input.urls.map(u => String(u || '').trim()).filter(Boolean).slice(0, 100)
    : [];
  if (!urls.length) {
    throw new Error('Input "urls" must contain at least one public website URL or domain.');
  }

  const suppliedKey = String(input?.apiKey || input?.api_key || process.env.SHIPCHECK_API_KEY || '').trim();
  const usingOwnKey = Boolean(suppliedKey);
  const saveReport = input?.saveReport !== false;
  const failOnCritical = Boolean(input?.failOnCritical);

  const post = deps.postJson || postJson;
  const pushData = deps.pushData || (row => Actor.pushData(row));
  const charge = deps.charge || (opts => Actor.charge(opts));
  const apiKey = suppliedKey || await (deps.mintFreeKey || mintFreeKey)();

  let succeeded = 0;
  let failed = 0;
  let totalCritical = 0;

  for (const targetUrl of urls) {
    try {
      const { res, data } = await post(
        `${BASE_URL}/v1/audit`,
        { url: targetUrl, save_report: saveReport },
        { 'X-API-Key': apiKey },
      );

      if (!res.ok || !data || data.error || typeof data.score !== 'number') {
        failed++;
        const msg = data?.error || `HTTP ${res.status}`;
        log.warning(`Audit failed for ${targetUrl}: ${msg}`);
        if (res.status === 401 || res.status === 402 || res.status === 429) {
          log.warning(`Upgrade ShipCheck quota: Starter €19/mo (${UPGRADE_STARTER}) · Pro €49/mo (${UPGRADE_PRO}) · Agency €149/mo (${UPGRADE_AGENCY})`);
        }
        await pushData({
          url: targetUrl,
          error: msg,
          status_code: res.status,
          score: null,
          grade: null,
          critical_count: null,
          warning_count: null,
          ssl_days_left: null,
          broken_links: null,
          security_score: null,
          seo_score: null,
          dmarc_ok: null,
          report_url: null,
          issues: [],
        });
        if (res.status === 402) break;
        continue;
      }

      const row = mapAuditRow(targetUrl, data);
      await pushData(row);
      succeeded++;
      totalCritical += row.critical_count;

      // Charge PPE strictly after a verified successful scorecard (skip when user brings their own apiKey).
      if (!usingOwnKey && typeof charge === 'function') {
        try {
          await charge({ eventName: 'site_audited' });
        } catch (chargeErr) {
          log.debug(`PPE charge skipped (${chargeErr.message})`);
        }
      }
    } catch (err) {
      failed++;
      log.warning(`Audit error for ${targetUrl}: ${err.message}`);
      await pushData({
        url: targetUrl,
        error: err.message,
        score: null,
        grade: null,
        critical_count: null,
        warning_count: null,
        ssl_days_left: null,
        broken_links: null,
        security_score: null,
        seo_score: null,
        dmarc_ok: null,
        report_url: null,
        issues: [],
      });
    }
  }

  log.info(`ShipCheck batch finished: ${succeeded} audited, ${failed} failed, ${totalCritical} critical issue(s).`);
  return { succeeded, failed, totalCritical, failOnCritical };
}

async function main() {
  await Actor.init();
  try {
    const input = await Actor.getInput() || {};
    const summary = await runAuditBatch(input);
    if (summary.failOnCritical && summary.totalCritical > 0) {
      await Actor.fail(`ShipCheck found ${summary.totalCritical} critical issue(s) across audited sites.`);
    }
  } catch (err) {
    await Actor.fail(err?.message || String(err));
  } finally {
    await Actor.exit();
  }
}

if (require.main === module) {
  main();
}

module.exports = { mapAuditRow, runAuditBatch };
