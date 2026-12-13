---
title: "Security & Vulnerability Disclosure Policy | Restoring Democracy's Promise"
description: "How to report security vulnerabilities to Restoring Democracy’s Promise, including research guidelines, scope, safe harbor, and coordinated disclosure."
canonical: "https://restoring-democracy.org/security-policy/"
---

# Security & Vulnerability Disclosure

How to report security vulnerabilities affecting Restoring Democracy’s Promise and coordinate their disclosure.

Effective Date: June 14, 2026  ·  Last Updated: December 13, 2026

## Security at a Glance

Restoring Democracy’s Promise welcomes good-faith security research that helps protect our readers, sources, and systems.

-   Report vulnerabilities to [security@restoring-democracy.org](mailto:security@restoring-democracy.org).
-   Research must remain within the [scope](https://restoring-democracy.org/security-policy/#scope) of this policy.
-   We typically acknowledge credible reports within a few business days.
-   Stop immediately if you encounter confidential or personal information.
-   We do not operate a paid bug-bounty program.

**Reporting a confidential news tip?**

For documents, firsthand information, or confidential material related to an investigation, use our [Secure Tips](https://restoring-democracy.org/secure-tips/) page.

## How to Report a Vulnerability

Email security reports to [security@restoring-democracy.org](mailto:security@restoring-democracy.org). Our [security.txt](https://restoring-democracy.org/.well-known/security.txt) file is the authoritative, machine-readable list of contacts.

To help us validate and resolve the issue, include where you can:

-   The affected URL, page, or component.
-   A clear description of the issue and its potential impact.
-   Step-by-step instructions to reproduce it.
-   A proof of concept, screenshots, or relevant request and response details.
-   How you would like to be credited, or whether you prefer to remain anonymous.

Report promptly after discovery, and give us a reasonable opportunity to respond before any public disclosure. If your report contains sensitive details and you require encryption, say so in your first message and we will arrange a secure channel.

## Scope

This policy covers the systems we operate directly. Services we rely on but do not control are handled by their own providers.

### In Scope

-   The public website at **restoring-democracy.org**, including its exhibits and infographics.
-   Our published static assets and configuration served from that domain.

### Out of Scope

-   **investigations.restoring-democracy.org**: our newsletter and articles are hosted by Substack. Report issues there to Substack.
-   **Third-party platforms** we rely on, including Cloudflare, Netlify, Substack, Zoho Mail, Tally, and GitHub. Report vulnerabilities in those services to the respective provider.

## Safe Harbor

We will not pursue or support legal action against researchers who, in good faith, discover and report vulnerabilities in accordance with this policy. We consider security research conducted consistent with these guidelines to be authorized, and we will work with you to understand and resolve the issue promptly.

If a third party initiates legal action against you for activity carried out in good-faith compliance with this policy, we will make it known that your conduct was authorized. If you are ever unsure whether a specific action is permitted, ask us first.

## Guidelines for Researchers

Follow these rules when conducting research under this policy.

### Do No Harm

Avoid privacy violations, data loss, and service disruption. Access only data that belongs to you or to test accounts you control. Never access, modify, or destroy anyone else’s data.

### No Disruptive Testing

Do not run denial-of-service tests, high-volume automated scanning, brute-force attacks, or spam. Do not attempt social engineering of our staff or readers, or any physical access to our infrastructure.

### Coordinate Disclosure

Give us a reasonable opportunity to remediate before disclosing publicly, and coordinate timing with us. Comply with all applicable laws throughout your research.

## Protecting Sources and Confidential Information

If you encounter confidential source material, unpublished reporting, or personal information during your research, stop immediately. Do not access, copy, modify, or retain the material. Notify us promptly without including sensitive information in your initial report.

Respecting these safeguards is an essential condition of good-faith research under this policy.

## What to Expect From Us

-   We will acknowledge credible reports as promptly as we can, typically within a few business days.
-   We will keep you reasonably informed as we validate the issue and work toward a fix.
-   With your permission, we are glad to credit your contribution publicly. If you prefer to remain anonymous, we will respect that.
-   We do not operate a paid bug-bounty program, but we value and acknowledge responsible disclosure.

## Reports That Usually Do Not Qualify

Our website is static and document-first. The following are generally not treated as actionable on their own, absent a demonstrated, exploitable impact:

-   Findings from automated scanners without a working proof of concept.
-   Missing or misconfigured security headers, or other best-practice recommendations, without a concrete exploit.
-   Rate-limiting or brute-force observations without demonstrated impact.
-   Clickjacking on pages without sensitive actions, self-XSS, or issues requiring unlikely user interaction or end-of-life browsers.
-   Social engineering, physical attacks, and denial-of-service.
-   Vulnerabilities in third-party platforms (see [Scope](https://restoring-democracy.org/security-policy/#scope)).

If you are unsure whether something qualifies, report it anyway and let us assess it. We would rather hear about a borderline issue than miss a real one.

## Policy Updates

We may revise this policy; the current version governs.
