# Quota Folio

A private, browser-based field notebook for investigating when Groq reported a different quota to a workload. Follow one organization, project, tier and model through its response headers. An operator can identify the last observation with the old limit and the first with the new one, then compare that interval against a deployment or configuration change.

[Open Quota Folio](https://tulasiram2005.github.io/quota-folio/)

## Run

From this repository, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` and open http://127.0.0.1:8000. The first screen contains explicitly illustrative observations. Python 3.9+ is sufficient for capture. The site uses plain HTML, CSS and JavaScript with system fonts and no runtime packages.

## Use real observations

Place docs/capture.py beside your Python application. After an existing Groq request, call `capture(response.headers, scope, model)` and write the returned dictionary as one JSON line. The site’s capture guide includes a copyable example. Supply a pseudonymous scope that uniquely represents the organization, project and service tier. Use a separate file per writer and concatenate completed lines before import. Keep logging failures isolated from the application request path.

Alternatively, supply a JSON object containing response headers on standard input. This example exercises the complete path with illustrative values.

```sh
printf '%s\n' '{"x-ratelimit-limit-requests":"14400","x-ratelimit-limit-tokens":"18000"}' |
  python3 docs/capture.py --scope classroom-free --model example-model > example.jsonl
```

Choose **Import observations** and select the JSONL file. Select the measure and use the slider or arrow keys to compare observations. A missing measure is excluded from that measure’s series. The x-axis uses observation order, so equal spacing can represent unequal time intervals. Dates are UTC. Reload to clear the session. Your source JSONL is the durable history.

## Interpretation and security

The adapter retains two integer limit headers, a local capture timestamp, a version, the provider, and caller-supplied scope and model. A change can reflect a project setting, tier or upstream policy. The ledger cannot establish which caused it, the exact instant between samples, or whether a future request will succeed. A 429 can reflect several simultaneous constraints.

Imported files stay in browser memory. CSP blocks application network connections, forms and third-party scripts. Imports reject unknown fields, conflicting records, invalid dates, and more than 5,000 rows or 2 MB. Rendered values use DOM text APIs. The public deployment contains only static code and sample data. Treat scope and model labels as public-safe aliases. Keep real logs outside the repository and under local access controls. A compromised hosting account could replace static code, so review changes to docs/ before release.

## Verify and deploy

Run `python3 -m unittest discover -s tests` and `node --test tests/*.test.js` with Node 20+. Serve docs/ and exercise file import, measure switching and keyboard navigation. On a public GitHub Free repository, select **Settings → Pages → Deploy from a branch → main → /docs** and enforce HTTPS. Verify the deployed notebook in a fresh tab. Revert the release commit to roll back. Unpublish Pages to suspend hosting. No paid domain, hosted database, analytics service, model invocation or scheduled runner is required.

## Independent evaluation

**Proceed with a scoped pilot.** A public change feed already exists, and Groq exposes project-level usage and latency metrics. A historical feed alone is a weak differentiator. This notebook tests whether two dated, account-scoped observations help an operator explain an incident without operating a proxy or exporting request content. Free-tier economics are favorable even at zero adoption. Demand, superiority and mechanism novelty remain open questions. [Existing tracker](https://github.com/llerandi/llm-rate-limits-tracker) · [Groq metrics](https://console.groq.com/docs/prometheus-metrics)

**Defer adaptive probing and Fallback Passport.** One observer cannot distinguish a tighter project quota from temporary capacity or another workload consuming shared quota from status codes alone. Groq allows tighter project-level limits under its organization ceiling. Gemini limits also vary by project and model. Fallback equivalence requires representative replay data and a prespecified acceptable regression per capability. The supplied research contains neither field evidence of reliable limiter identification nor validation of fallback equivalence. [Groq project limits](https://console.groq.com/docs/projects) · [Groq header units](https://console.groq.com/docs/rate-limits) · [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)

**Evidence required to expand.** Replay one authentic, consented incident with a known configuration change and one steady workload as a control. Ask three operators to identify the affected scope, unit, and time interval using their existing tools and then the notebook, alternating order. Record errors, completion times and whether operators use it again on another incident. Expand only if it improves diagnosis and sees repeat use. A design percentile requires a defined peer set and independent testing. The original 500-configuration mechanism benchmark remains a prerequisite for an active-probing research claim.

**Cost envelope.** Local processing costs zero in service charges. GitHub Pages supports public projects on GitHub Free with a 1 GB published-site limit and a soft 100 GB monthly bandwidth limit. If throttled, users can serve the same release locally. This implementation provisions no metered fallback. [GitHub Pages limits and eligibility](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## Public incident replay · July 17, 2025

A developer published a failed Groq tool-call trace for `moonshotai/kimi-k2-instruct`. The HTTP response date was 10:14:08 UTC. Its limit headers reported 500,000 requests per day and 250,000 tokens per minute. These historical values belong to this response. Its service tier and project identity are unknown. The published JSONL contains the timestamp, model and allowlisted limits with a case-specific alias. [Original report, pinned revision](https://gist.github.com/igor9silva/07422fc1ce168737168440d2bc027f3e/4ed95daeddce6e410f174cdfa1b90f4561f72f1f)

Open the capture guide in the notebook, download the single-observation replay and import it. Switching measures shows each value as a baseline. This reproduces the capture format against public field evidence. The trace supplies no earlier comparable observation, confirmed quota change or operator timing. For the next pilot, supply two or more sanitized records from the same scope and model spanning a known change, its independently recorded time, and permission to analyze the records locally. Share pilot data publicly only with separate consent.

### Locate a change interval

Select a workload and measure. **Jump to change** lists the observed transitions, newest first. Selecting one moves the chart cursor and ledger to the first new value and displays both boundary reports with UTC timestamps. The shaded chart interval spans those two comparable observations. Missing headers can widen that interval. Multiple unobserved changes can occur within it. One record yields a baseline, and a constant series yields no observed transitions. Use an independent configuration history to investigate cause.

### Replay an independently recorded change locally

Before opening a capture, write down the scope, model, measure, old and new limits, and effective UTC time from the configuration record. A ticket creation time can precede the effective time. Record clock precision and any known clock skew separately. Keep the raw incident and operator measurements local.

Run this command from the checkout with Node 20+. The arguments below illustrate the format.

```sh
node pilot/compare.cjs limits.jsonl lab-free example-model rpd 2026-01-02T09:00:00.000Z 14400 12000
```

The check uses the last comparable observation strictly before the event and the first at or after it. It reports both values, timestamps and the interval width. **consistent** means those values agree with the independent record. Shared timing alone cannot establish cause. **values-differ** means sufficient observations exist but one or both values disagree. **insufficient-coverage** means at least one side has no comparable observation. Valid comparisons print JSON and exit zero for all three outcomes. Invalid inputs exit nonzero. Use results for operator timing only after the operator submits an independent diagnosis.

A public multi-model error report was also reviewed. The repeated quota header block has the same timestamp, so counting it twice would overstate coverage. [Vane issue 980](https://github.com/ItzCrazyKns/Vane/issues/980)

### First capture on macOS

With your Groq organization on the Free plan, run `./pilot/first-capture.command` from this checkout and enter a key for Personal / Default Project at the hidden terminal prompt. The helper makes one short chat request, performs no retries, and writes the sanitized quota observation to a private file under the ignored local-captures directory. Use **Import observations** to inspect it. The helper requires Python 3 and a terminal. It labels the scope for this specific project and assumes you have verified its Free plan.

The browser also supports the pilot check. Import the capture files together, select the workload and measure, and open **Check a recorded configuration change**. Enter the effective time in UTC and both limits from an independent record. The browser and CLI use the same comparison function. Each import replaces the previous selection, sorts observations and deduplicates exact repeats. A conflicting or invalid file leaves the current dataset intact.
