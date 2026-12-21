# SentinelOps — Security Operations (SOC) & Cyber Risk Platform

Dependency-free web app (plain HTML + CSS + JavaScript) with 20 modules in 6 groups and role-based access.

## Run
Option 1: double-click `index.html`.
Option 2 (recommended): `python3 -m http.server 8000` in this folder, then open http://localhost:8000
No npm, no build step, no internet needed.

## Sign in (demo accounts)
| Role | Email | Password |
|---|---|---|
| Administrator | admin@sentinelops.demo | Admin@123 |
| SOC Analyst | analyst@sentinelops.demo | Analyst@123 |
| Security Engineer | engineer@sentinelops.demo | Engineer@123 |
| Compliance Auditor | auditor@sentinelops.demo | Auditor@123 |

(`analyst2@…` / Analyst@456 also exists; `contractor@…` is a disabled account used to show the blocked state; `meera.joshi@…` is a pending access request waiting in the admin's approval queue. The login page has "Use" buttons that fill the four main accounts in.)

## New users
- **Request access**: the sign-in page links to a sign-up form (name, work email, requested role, password, optional note). Admin cannot be requested.
- The new account is **pending**: it cannot sign in and has no access until an administrator acts. Trying to sign in shows "awaiting administrator approval".
- **Administrator** sees a *Pending access requests* panel in Users & Roles (and a KPI on the dashboard). **Approve** lets them choose the final role (it pre-selects the requested one); **Reject** deletes the request. Both are written to the audit log.
- Admins can also create users directly (Users & Roles → Add user) and reset passwords.

## What each role gets
| Module group | Admin | SOC Analyst | Security Engineer | Compliance Auditor |
|---|---|---|---|---|
| Detection & Response | full | create/edit | read | read |
| Assets & Vulnerabilities | full | read | full | read |
| Identity & Access | full | — | read | read |
| Network & Endpoint | full | read | create/edit | read |
| Threat Intelligence | full | full | — | read |
| Risk & Compliance | full | — | — | create/edit |
| Users & Roles, Audit Log | yes | — | — | — |

Each role lands on its own dashboard (admin: platform/audit overview; analyst: triage queue; engineer: vulnerabilities, certificates, endpoint health; auditor: risks, controls, audits). The sidebar, search, analytics and every Add / Edit / Delete button only show what the role may use, and URLs for forbidden pages show "Access denied".

## Features
- Self-service access requests with admin approval, sign in / sign out, 8-hour sessions, 30-minute idle timeout, 5-attempt lockout, profile page with password change
- Admin: add users, change roles, disable/enable, reset passwords, audit log (sign-ins, record changes, exports) with CSV export
- Per-module list: search, filters, sortable columns, pagination, add/edit/delete with validation, CSV export, charts, anomaly detection
- Record detail with previous/next navigation, Analytics Studio, global search, dark mode, responsive layout

## Important
Sign-in is a **browser-only demo**: accounts, sessions and the audit log are stored in localStorage (passwords are salted + SHA-256 hashed). It demonstrates the access-control flow but is not a substitute for server-side authentication. All data is synthetic.

## Layout
- `js/core/`     hand-written engine (auth, router, UI, charts, dashboards, pages)
- `js/modules/`  generated per-module logic;  `js/data/` generated seed data (1,900 records per module, lazy-loaded)
- `tools/generate.py`   regenerate everything: `python3 tools/generate.py 1900`
- `tools/smoke-test.js` end-to-end test (see below)

## Tests
`node tools/smoke-test.js` drives the real app code through a DOM stub: sign-in/out, lockout, session expiry, the full role × module access matrix, a link crawl of every reachable page, a click on every button, form-driven add/edit/delete, and admin user management. Handy switches: `ONLY_ROLE=analyst`, `SKIP_CLICKS=1`, `ROLES_ONLY=1`.
