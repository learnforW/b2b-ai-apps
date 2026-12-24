# Northwind Cloud Analytics Inc. — Internal Information Security Policy (v2.4)
> **Fictional Sample Policy:** For demonstration purposes only. Contact: security@northwind-cloud.example

## [POL-01] Data Encryption in Transit & at Rest
All customer data transmitted over public networks is encrypted using TLS 1.3 (minimum TLS 1.2 with strong AEAD cipher suites) and HTTP Strict Transport Security (HSTS). All production databases, backups, and object storage buckets are encrypted at rest using AES-256 managed via AWS KMS. Northwind rotates platform-managed KMS encryption keys automatically every 365 days. Customer-managed encryption keys (CMEK / BYOK) and FIPS 140-3 dedicated hardware HSMs are not currently supported.

## [POL-02] Identity, Access Management & MFA
Production infrastructure and administrative portals enforce SSO via SAML 2.0 / OIDC with mandatory hardware or TOTP multi-factor authentication (MFA) for 100% of employees. Access follows Role-Based Access Control (RBAC) and least-privilege principles. Quarterly user access reviews are conducted by Engineering Leadership, and offboarded employee credentials are revoked within 4 hours of HR notification. Shared root or generic production accounts are strictly prohibited.

## [POL-03] Cloud Hosting, Network Isolation & Data Residency
Production workloads run exclusively in AWS US-East-1 (Northern Virginia) inside isolated Virtual Private Clouds (VPCs) with private database subnets, WAF filtering, and automated DDoS mitigation via AWS Shield Standard. Production and staging/development environments are logically separated into distinct AWS accounts with zero production customer data permitted in non-production environments. EU-only sovereign data residency (e.g., Frankfurt / eu-central-1) is not currently available.

## [POL-04] Backups, High Availability & Disaster Recovery
Production PostgreSQL databases run in Multi-AZ active-standby configuration with automated daily encrypted snapshots and point-in-time recovery (PITR) retained for 30 days. Backups are replicated cross-region to AWS US-West-2. Northwind targets a Recovery Point Objective (RPO) of 1 hour and Recovery Time Objective (RTO) of 4 hours, validated through annual backup restoration drills.

## [POL-05] Secure Software Development (SDLC) & Change Management
All production code changes require peer code review by at least one senior engineer, automated unit/integration CI checks, and branch protection on main branches. Static Application Security Testing (SAST) and automated software composition analysis (SCA / Dependabot) run on every pull request. Secrets scanning blocks hardcoded API keys or credentials from merging into source repositories.

## [POL-06] Vulnerability Management & Patching
Automated infrastructure and container vulnerability scans execute weekly across all production workloads. Critical vulnerabilities (CVSS 9.0+) are remediated within 72 hours, High vulnerabilities (CVSS 7.0–8.9) within 14 days, and Medium vulnerabilities within 30 days.

## [POL-07] Logging, Monitoring & Alerting
Centralized audit logs capture authentication events, privilege changes, API access, and administrative actions. Security logs are stored in an append-only log archive with 365-day retention and monitored via automated alerting rules for anomalous logins and error spikes. Security alerts route to an on-call engineering rotation.

## [POL-08] Incident Response & Breach Notification
Northwind maintains a documented Incident Response Plan (IRP) tested via an annual tabletop exercise. In the event of a confirmed security incident impacting customer data, Northwind notifies affected customers in writing within 72 hours of confirmation, providing root cause analysis, scope of impact, and remediation steps.

## [POL-09] Compliance Certifications & External Audits
Northwind Cloud Analytics completed its SOC 2 Type I examination in October and is currently in its 6-month observation window for SOC 2 Type II (SOC 2 Type II report is in progress and not yet issued). All billing is outsourced to Stripe and no raw cardholder data touches Northwind systems.

## [POL-10] Data Retention, Deletion & Tenant Isolation
Customer accounts are logically isolated at the database layer via strict tenant_id scoping enforced in server-side middleware. Customers may export their workspace data in CSV or JSON format at any time. Upon written contract termination or deletion request, Northwind permanently deletes all active customer data within 30 calendar days and purges encrypted backups as the 30-day rolling retention cycle expires.

## [POL-11] Endpoint Security, Background Checks & Training
All company-issued laptops enforce full-disk encryption (FileVault / BitLocker), automatic 5-minute screen lock, centrally managed endpoint detection and response (EDR) agents, and automated OS security updates. All US-based hires complete criminal background checks prior to start date, sign confidentiality/NDA agreements, and complete annual security awareness and phishing training.

## [POL-12] Vendor Risk, Subprocessors & AI Data Governance
Northwind maintains an approved subprocessor register (AWS, Stripe, Cloudflare, Google Cloud) reviewed annually for SOC 2 or equivalent attestations. Customer data processed through AI features is transmitted over encrypted API channels with zero-data-retention / no-model-training contractual terms; customer inputs are never used to train foundation AI models. Northwind currently carries $2M in aggregate Cyber Liability Insurance ($10M+ cyber liability coverage is not currently held).
