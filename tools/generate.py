#!/usr/bin/env python3
"""SentinelOps generator: builds js/modules/*.js, js/data/*.js and index.html from the MODULE SPEC below.
Run:  python3 tools/generate.py [records_per_module]
"""
import json, os, random, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = int(sys.argv[1]) if len(sys.argv) > 1 else 1900

ZONES = ["Mumbai", "Hyderabad", "Bengaluru", "Chennai", "Delhi NCR", "Pune", "Kolkata", "Singapore", "Frankfurt", "Virginia", "London", "Sydney"]
FIRST = ["Ramesh", "Suresh", "Lakshmi", "Venkata", "Narayana", "Sunitha", "Mahesh", "Padma", "Srinivas", "Anitha",
         "Ravi", "Kavitha", "Gopal", "Bhargavi", "Prasad", "Swathi", "Nagaraju", "Rekha", "Chandra", "Mounika",
         "Harish", "Deepa", "Murali", "Jyothi", "Sai", "Manasa", "Kiran", "Usha", "Balaji", "Vani"]
LAST = ["Reddy", "Naidu", "Rao", "Sharma", "Goud", "Yadav", "Chowdary", "Kumar", "Babu", "Raju", "Setty", "Nayak"]
STATUS = ["Active", "Pending", "Completed", "Under Review", "Suspended"]

# (id, title, group, icon, description, (words A, words B), [selects], [numbers], owner label)
# selects: (key, label, [options]);  numbers: (key, label, lo, hi, decimals, unit)
S = lambda k, l, o: (k, l, o)
Nm = lambda k, l, lo, hi, d=0, u="": (k, l, lo, hi, d, u)

SPEC = [
 # ---------------- Detection & Response ----------------
 ("security_alerts", "Alert Queue", "Detection & Response", "🚨", "Alerts raised by SIEM, EDR and cloud detections awaiting triage.",
  (["Impossible travel", "Brute force", "Suspicious PowerShell", "Anomalous DNS", "Privilege escalation", "Data exfil volume", "Rare process", "Geo anomaly"], ["Alert", "Detection", "Signal"]),
  [S("source", "Source", ["SIEM", "EDR", "Cloud", "Email gateway", "WAF", "IDS"]), S("severity", "Severity", ["Informational", "Low", "Medium", "High", "Critical"])],
  [Nm("score", "Risk score", 1, 100, 0, ""), Nm("events", "Related events", 1, 900, 0, ""), Nm("age", "Age", 0, 96, 0, "h")], "Assigned analyst"),
 ("incidents", "Incidents", "Detection & Response", "🔥", "Confirmed security incidents under investigation or closed.",
  (["Account takeover", "Ransomware precursor", "Insider misuse", "Phishing compromise", "Cloud misconfiguration", "DDoS", "Credential stuffing"], ["Incident", "Case", "Investigation"]),
  [S("category", "Category", ["Account compromise", "Malware", "Data exposure", "Denial of service", "Policy violation", "Unauthorised access"]), S("severity", "Severity", ["Low", "Medium", "High", "Critical"])],
  [Nm("mttd", "Time to detect", 0.1, 240, 1, "h"), Nm("mttr", "Time to resolve", 0.5, 400, 1, "h"), Nm("cost", "Estimated cost", 0, 9000000, 0, "₹")], "Incident commander"),
 ("playbooks", "Response Playbooks", "Detection & Response", "📘", "Automated and manual runbooks used by responders.",
  (["Phishing triage", "Isolate host", "Disable account", "Block indicator", "Rotate keys", "Cloud snapshot", "Ransomware containment"], ["Playbook", "Runbook", "Workflow"]),
  [S("mode", "Mode", ["Automated", "Semi-automated", "Manual"]), S("approval", "Approval", ["None", "Analyst", "Manager", "CISO"])],
  [Nm("steps", "Steps", 3, 40, 0, ""), Nm("runs", "Runs (30d)", 0, 900, 0, ""), Nm("success", "Success rate", 55, 100, 0, "%")], "Maintainer"),
 ("threat_hunts", "Threat Hunts", "Detection & Response", "🔭", "Hypothesis-driven hunts with findings and coverage.",
  (["Lateral movement", "Persistence", "Living off the land", "Beaconing", "Credential access", "Unusual cloud API"], ["Hunt", "Sweep", "Campaign"]),
  [S("framework", "ATT&CK tactic", ["Initial Access", "Execution", "Persistence", "Privilege Escalation", "Defense Evasion", "Lateral Movement", "Exfiltration"]), S("outcome", "Outcome", ["No findings", "Benign", "Suspicious", "Confirmed threat"])],
  [Nm("hosts", "Hosts scanned", 20, 9000, 0, ""), Nm("findings", "Findings", 0, 30, 0, ""), Nm("hours", "Effort", 2, 80, 0, "h")], "Hunter"),
 ("detection_rules", "Detection Rules", "Detection & Response", "📐", "Correlation and Sigma-style rules with tuning data.",
  (["Multiple failed logins", "New admin created", "Mass file rename", "Rare parent process", "Tor exit access", "Disabled logging", "Large upload"], ["Rule", "Detection", "Analytic"]),
  [S("language", "Language", ["Sigma", "KQL", "SPL", "YARA-L", "Custom"]), S("lifecycle", "Lifecycle", ["Draft", "Testing", "Production", "Deprecated"])],
  [Nm("fp", "False positive rate", 0, 70, 0, "%"), Nm("hits", "Hits (30d)", 0, 9000, 0, ""), Nm("coverage", "Coverage", 5, 100, 0, "%")], "Detection engineer"),
 ("correlation_events", "Correlated Events", "Detection & Response", "🕸️", "Groups of related telemetry linked into one storyline.",
  (["Login chain", "Process tree", "Network pivot", "Cloud API chain", "Email to endpoint"], ["Cluster", "Storyline", "Chain"]),
  [S("origin", "Origin", ["Identity", "Endpoint", "Network", "Cloud", "Email"]), S("verdict", "Verdict", ["Benign", "Suspicious", "Malicious", "Unknown"])],
  [Nm("nodes", "Entities", 2, 120, 0, ""), Nm("span", "Time span", 1, 4000, 0, "min"), Nm("conf", "Confidence", 20, 99, 0, "%")], "Analyst"),
 ("response_actions", "Response Actions", "Detection & Response", "🛠️", "Containment and remediation actions executed.",
  (["Isolate endpoint", "Reset password", "Revoke token", "Block IP", "Quarantine mail", "Kill process", "Disable key"], ["Action", "Task", "Step"]),
  [S("target", "Target", ["Endpoint", "Account", "Network", "Mailbox", "Cloud role"]), S("result", "Result", ["Success", "Partial", "Failed", "Reverted"])],
  [Nm("duration", "Duration", 1, 600, 0, "s"), Nm("blast", "Assets affected", 1, 400, 0, ""), Nm("approvals", "Approvals", 0, 3, 0, "")], "Executor"),
 ("escalations", "Escalations", "Detection & Response", "📞", "Escalations to leadership, legal and regulators.",
  (["CISO brief", "Legal hold", "Regulator notice", "Customer notice", "Exec war room"], ["Escalation", "Notice", "Page"]),
  [S("to", "Escalated to", ["CISO", "Legal", "DPO", "CEO office", "Regulator", "Customer"]), S("channel", "Channel", ["Phone", "Email", "Pager", "Bridge call"])],
  [Nm("ack", "Time to acknowledge", 1, 240, 0, "min"), Nm("people", "People engaged", 1, 60, 0, ""), Nm("sla", "SLA", 5, 240, 0, "min")], "Duty manager"),

 ("log_sources", "Log Sources", "Detection & Response", "🗃️", "Systems feeding the SIEM with health and parsing coverage.",
  (["Firewall", "Domain controller", "Cloud audit", "Proxy", "Mail gateway", "Database audit", "Kubernetes"], ["log source", "connector", "collector"]),
  [S("format", "Format", ["Syslog", "JSON", "CEF", "Windows Event", "API"]), S("health", "Health", ["Healthy", "Delayed", "Silent", "Parsing errors"])],
  [Nm("eps", "Events / sec", 1, 90000, 0, ""), Nm("lag", "Ingest lag", 0, 900, 0, "s"), Nm("parsed", "Parsed", 60, 100, 0, "%")], "Platform engineer"),

 # ---------------- Assets & Vulnerabilities ----------------
 ("assets", "Asset Inventory", "Assets & Vulnerabilities", "🖥️", "Servers, endpoints, network gear and SaaS tracked by criticality.",
  (["Web", "Database", "Domain controller", "Build", "File", "Mail", "Jump", "API gateway"], ["Server", "Node", "Host", "Appliance"]),
  [S("type", "Type", ["Server", "Laptop", "Network device", "IoT", "Cloud VM", "Mobile"]), S("criticality", "Criticality", ["Low", "Medium", "High", "Crown jewel"])],
  [Nm("exposure", "Exposure score", 0, 100, 0, ""), Nm("vulns", "Open vulns", 0, 60, 0, ""), Nm("uptime", "Uptime", 90, 100, 2, "%")], "Asset owner"),
 ("vulnerabilities", "Vulnerabilities", "Assets & Vulnerabilities", "🩹", "Scanner findings with CVSS and remediation state.",
  (["Outdated TLS", "Unpatched kernel", "Weak cipher", "Open admin port", "Deserialization flaw", "Missing header", "Default credentials", "Library CVE"], ["Finding", "Weakness", "Issue"]),
  [S("severity", "Severity", ["Low", "Medium", "High", "Critical"]), S("fix", "Remediation", ["Patch", "Config change", "Upgrade", "Compensating control", "Accept risk"])],
  [Nm("cvss", "CVSS", 0.5, 10, 1, ""), Nm("epss", "EPSS", 0.1, 97, 1, "%"), Nm("age", "Age", 0, 540, 0, "days")], "Remediation owner"),
 ("patch_jobs", "Patch Jobs", "Assets & Vulnerabilities", "📦", "Patch deployment runs and success rates.",
  (["Monthly OS", "Emergency", "Browser", "Database", "Firmware", "Hypervisor"], ["Patch wave", "Rollout", "Deployment"]),
  [S("ring", "Ring", ["Pilot", "Early", "Broad", "Critical systems"]), S("outcome", "Outcome", ["Succeeded", "Partial", "Rolled back", "Scheduled"])],
  [Nm("targets", "Targets", 5, 4000, 0, ""), Nm("success", "Success", 60, 100, 0, "%"), Nm("window", "Window", 0.5, 12, 1, "h")], "Change owner"),
 ("cloud_resources", "Cloud Resources", "Assets & Vulnerabilities", "☁️", "Cloud accounts, buckets, databases and posture findings.",
  (["Storage bucket", "Managed DB", "Kubernetes cluster", "Function", "Load balancer", "Key vault", "VPC"], ["Resource", "Instance", "Service"]),
  [S("provider", "Provider", ["AWS", "Azure", "GCP", "Oracle", "Private"]), S("posture", "Posture", ["Compliant", "Drift", "Misconfigured", "Public exposure"])],
  [Nm("cost", "Monthly cost", 200, 900000, 0, "₹"), Nm("findings", "Findings", 0, 40, 0, ""), Nm("tags", "Tag coverage", 20, 100, 0, "%")], "Cloud owner"),
 ("containers", "Container Images", "Assets & Vulnerabilities", "🐳", "Image scans, base-image drift and runtime policy.",
  (["payments-api", "auth-service", "frontend", "worker", "gateway", "reporting", "notifier"], ["image", "build", "release"]),
  [S("registry", "Registry", ["ECR", "ACR", "GCR", "Harbor", "Docker Hub"]), S("sign", "Signature", ["Signed", "Unsigned", "Invalid"])],
  [Nm("size", "Size", 30, 2400, 0, "MB"), Nm("criticals", "Critical CVEs", 0, 20, 0, ""), Nm("layers", "Layers", 5, 60, 0, "")], "Service owner"),
 ("certificates", "Certificates", "Assets & Vulnerabilities", "📜", "TLS and code-signing certificate lifecycle.",
  (["api", "www", "mail", "vpn", "sso", "internal", "partner"], ["cert", "wildcard", "leaf"]),
  [S("ca", "Issuer", ["DigiCert", "Let's Encrypt", "Sectigo", "Internal CA", "GlobalSign"]), S("algo", "Algorithm", ["RSA 2048", "RSA 4096", "ECDSA P-256", "ECDSA P-384"])],
  [Nm("days", "Days to expiry", -10, 700, 0, "days"), Nm("san", "SAN count", 1, 80, 0, ""), Nm("grade", "Config score", 40, 100, 0, "")], "Owner"),
 ("domains", "Domains & DNS", "Assets & Vulnerabilities", "🌐", "Owned domains, registrars and DNSSEC state.",
  (["corp", "portal", "support", "careers", "cdn", "mailer", "legacy"], ["domain", "zone", "site"]),
  [S("registrar", "Registrar", ["GoDaddy", "Namecheap", "Route 53", "Cloudflare", "MarkMonitor"]), S("dnssec", "DNSSEC", ["Enabled", "Disabled", "Misconfigured"])],
  [Nm("expiry", "Days to renewal", 3, 800, 0, "days"), Nm("records", "Records", 2, 600, 0, ""), Nm("ttl", "Median TTL", 60, 86400, 0, "s")], "Domain owner"),
 ("software_inventory", "Software Inventory", "Assets & Vulnerabilities", "🧩", "Installed software, versions and licence risk.",
  (["Java runtime", "Browser", "PDF reader", "Remote access", "IDE", "Database client", "Office suite"], ["package", "app", "tool"]),
  [S("approval", "Approval", ["Approved", "Restricted", "Unapproved", "Under review"]), S("support", "Vendor support", ["Supported", "Extended", "End of life"])],
  [Nm("installs", "Installs", 1, 9000, 0, ""), Nm("outdated", "Outdated", 0, 100, 0, "%"), Nm("licence", "Licence cost", 0, 900000, 0, "₹")], "Software owner"),

 # ---------------- Identity & Access ----------------
 ("user_accounts", "User Accounts", "Identity & Access", "👤", "Workforce identities with risk and dormancy signals.",
  (["Engineering", "Finance", "HR", "Support", "Sales", "Contractor", "Executive"], ["user", "account", "identity"]),
  [S("dept", "Department", ["Engineering", "Finance", "HR", "Support", "Sales", "Operations"]), S("risk", "Identity risk", ["Low", "Medium", "High"])],
  [Nm("idle", "Days since login", 0, 400, 0, "days"), Nm("groups", "Group memberships", 1, 60, 0, ""), Nm("failed", "Failed logins (30d)", 0, 80, 0, "")], "Manager"),
 ("privileged_access", "Privileged Access", "Identity & Access", "🔑", "Privileged sessions, vault checkouts and approvals.",
  (["Domain admin", "Root", "DBA", "Cloud owner", "Break-glass", "Backup operator"], ["session", "checkout", "grant"]),
  [S("method", "Method", ["PAM vault", "JIT elevation", "Standing", "Break-glass"]), S("review", "Review", ["Approved", "Pending", "Flagged", "Revoked"])],
  [Nm("duration", "Duration", 5, 600, 0, "min"), Nm("cmds", "Commands", 0, 900, 0, ""), Nm("risk", "Session risk", 0, 100, 0, "")], "Requester"),
 ("access_reviews", "Access Reviews", "Identity & Access", "✅", "Periodic entitlement certification campaigns.",
  (["Quarterly", "Annual", "Joiner-mover-leaver", "Privileged", "Vendor"], ["review", "campaign", "attestation"]),
  [S("scope", "Scope", ["Applications", "Groups", "Roles", "Cloud IAM"]), S("decision", "Decision", ["Certified", "Revoked", "Pending", "Escalated"])],
  [Nm("items", "Entitlements", 10, 9000, 0, ""), Nm("revoked", "Revoked", 0, 40, 0, "%"), Nm("overdue", "Overdue", 0, 60, 0, "days")], "Reviewer"),
 ("mfa_enrollments", "MFA Enrollments", "Identity & Access", "📲", "Multi-factor method coverage across the workforce.",
  (["Authenticator app", "Hardware key", "SMS", "Push", "Passkey", "Biometric"], ["enrolment", "factor", "device"]),
  [S("factor", "Factor", ["TOTP", "FIDO2", "SMS", "Push", "Passkey"]), S("strength", "Strength", ["Phishing-resistant", "Strong", "Weak"])],
  [Nm("devices", "Devices", 1, 5, 0, ""), Nm("prompts", "Prompts (30d)", 0, 300, 0, ""), Nm("denied", "Denied", 0, 30, 0, "")], "User"),
 ("login_anomalies", "Login Anomalies", "Identity & Access", "🧭", "Risky sign-ins flagged by identity analytics.",
  (["New device", "Impossible travel", "Anonymiser", "Odd hours", "Legacy protocol", "Password spray"], ["sign-in", "attempt", "session"]),
  [S("signal", "Signal", ["Geo velocity", "TOR/VPN", "Device change", "Time anomaly", "Protocol"]), S("action", "Action", ["Allowed", "MFA challenge", "Blocked", "Reset forced"])],
  [Nm("risk", "Risk score", 5, 100, 0, ""), Nm("distance", "Distance", 0, 14000, 0, "km"), Nm("attempts", "Attempts", 1, 400, 0, "")], "Account owner"),
 ("service_accounts", "Service Accounts", "Identity & Access", "🤖", "Non-human identities, keys and rotation health.",
  (["ci-runner", "backup", "etl", "monitoring", "deploy", "reporting", "integration"], ["svc", "bot", "principal"]),
  [S("auth", "Credential", ["Password", "API key", "Certificate", "Workload identity"]), S("rotation", "Rotation", ["Current", "Due", "Overdue", "Never rotated"])],
  [Nm("age", "Credential age", 1, 1500, 0, "days"), Nm("scopes", "Permissions", 1, 120, 0, ""), Nm("calls", "Calls / day", 0, 900000, 0, "")], "Owner"),
 ("sso_apps", "SSO Applications", "Identity & Access", "🔐", "SaaS apps connected to single sign-on.",
  (["CRM", "HRMS", "Ticketing", "Code host", "Finance", "Wiki", "Chat"], ["app", "tenant", "integration"]),
  [S("protocol", "Protocol", ["SAML", "OIDC", "SCIM", "Password vault"]), S("data", "Data class", ["Public", "Internal", "Confidential", "Restricted"])],
  [Nm("users", "Users", 5, 9000, 0, ""), Nm("scim", "SCIM coverage", 0, 100, 0, "%"), Nm("risk", "Vendor risk", 1, 100, 0, "")], "App owner"),

 # ---------------- Network & Endpoint ----------------
 ("firewall_rules", "Firewall Rules", "Network & Endpoint", "🧱", "Perimeter and segmentation rules with usage and shadowing.",
  (["Allow web", "Deny legacy", "DB access", "Admin SSH", "Partner VPN", "Backup traffic", "Any-any"], ["rule", "policy", "ACL"]),
  [S("action", "Action", ["Allow", "Deny", "Reject", "Inspect"]), S("zonepair", "Zone pair", ["DMZ→Internal", "Internet→DMZ", "Internal→Internet", "Server→DB", "Guest→Internet"])],
  [Nm("hits", "Hits (30d)", 0, 9000000, 0, ""), Nm("age", "Rule age", 1, 2400, 0, "days"), Nm("ports", "Open ports", 1, 400, 0, "")], "Rule owner"),
 ("network_flows", "Network Flows", "Network & Endpoint", "🔀", "Aggregated NetFlow records and unusual transfers.",
  (["East-west", "North-south", "Backup", "DNS", "Replication", "Update"], ["flow", "conversation", "session"]),
  [S("proto", "Protocol", ["TCP", "UDP", "ICMP", "GRE", "ESP"]), S("direction", "Direction", ["Inbound", "Outbound", "Lateral"])],
  [Nm("bytes", "Volume", 1, 90000, 0, "MB"), Nm("packets", "Packets", 100, 9000000, 0, ""), Nm("duration", "Duration", 1, 36000, 0, "s")], "Network engineer"),
 ("dns_queries", "DNS Telemetry", "Network & Endpoint", "🔎", "DNS query clusters with reputation and tunnelling signals.",
  (["Newly registered", "High entropy", "Known C2 family", "Typo-squat", "Ad network", "CDN"], ["lookup", "query set", "resolver log"]),
  [S("category", "Category", ["Business", "Cloud", "Ads", "Newly registered", "Suspicious", "Blocked"]), S("verdict", "Verdict", ["Allow", "Sinkhole", "Block", "Monitor"])],
  [Nm("queries", "Queries", 1, 900000, 0, ""), Nm("entropy", "Entropy", 1, 5, 2, ""), Nm("rep", "Reputation", 0, 100, 0, "")], "Resolver admin"),
 ("endpoints", "Endpoints", "Network & Endpoint", "💻", "Managed laptops and workstations with agent health.",
  (["Windows 11", "macOS", "Ubuntu", "Windows 10", "ChromeOS", "Server 2022"], ["laptop", "workstation", "device"]),
  [S("os", "OS", ["Windows", "macOS", "Linux", "ChromeOS"]), S("agent", "Agent health", ["Healthy", "Outdated", "Disabled", "Missing"])],
  [Nm("patch", "Patch level", 40, 100, 0, "%"), Nm("lastseen", "Last seen", 0, 240, 0, "h"), Nm("encrypt", "Disk encrypted", 0, 100, 0, "%")], "Assigned user"),
 ("edr_detections", "EDR Detections", "Network & Endpoint", "🔬", "Endpoint detections with prevented/allowed outcomes.",
  (["Suspicious macro", "Credential dumping attempt", "Unsigned driver", "Script abuse", "Process injection", "Persistence key"], ["detection", "behaviour", "event"]),
  [S("tactic", "ATT&CK tactic", ["Execution", "Persistence", "Defense Evasion", "Credential Access", "Discovery", "Impact"]), S("outcome", "Outcome", ["Prevented", "Detected", "Allowed", "Quarantined"])],
  [Nm("conf", "Confidence", 30, 100, 0, "%"), Nm("procs", "Processes", 1, 80, 0, ""), Nm("files", "Files touched", 0, 3000, 0, "")], "Analyst"),
 ("vpn_sessions", "VPN Sessions", "Network & Endpoint", "🛰️", "Remote access sessions and posture checks.",
  (["Employee", "Contractor", "Vendor", "Admin", "Service"], ["session", "tunnel", "connection"]),
  [S("posture", "Posture", ["Compliant", "Non-compliant", "Unknown"]), S("client", "Client", ["IPsec", "SSL", "WireGuard", "ZTNA"])],
  [Nm("duration", "Duration", 1, 960, 0, "min"), Nm("data", "Data", 1, 9000, 0, "MB"), Nm("latency", "Latency", 8, 480, 0, "ms")], "User"),
 ("wifi_access_points", "Wi-Fi Access Points", "Network & Endpoint", "📶", "Access points, rogue detection and encryption modes.",
  (["Lobby", "Floor 1", "Floor 2", "Cafeteria", "Lab", "Warehouse", "Guest"], ["AP", "Radio", "Node"]),
  [S("security", "Security", ["WPA3", "WPA2-Enterprise", "WPA2-PSK", "Open"]), S("rogue", "Rogue scan", ["Clean", "Neighbour AP", "Suspected rogue"])],
  [Nm("clients", "Clients", 0, 160, 0, ""), Nm("channel", "Utilisation", 3, 98, 0, "%"), Nm("fw", "Firmware age", 0, 36, 0, "months")], "Network admin"),

 # ---------------- Threat Intelligence ----------------
 ("threat_actors", "Threat Actors", "Threat Intelligence", "🎭", "Tracked groups with motivation and target sectors.",
  (["APT", "FIN", "UNC", "TA", "Storm", "Group"], ["Alpha", "Bravo", "Cobalt", "Delta", "Ember", "Frost", "Granite"]),
  [S("motive", "Motivation", ["Espionage", "Financial", "Hacktivism", "Sabotage", "Unknown"]), S("sector", "Target sector", ["Finance", "Government", "Healthcare", "Technology", "Energy", "Retail"])],
  [Nm("relevance", "Relevance", 5, 100, 0, ""), Nm("campaigns", "Known campaigns", 1, 60, 0, ""), Nm("ttps", "Mapped TTPs", 3, 120, 0, "")], "Intel analyst"),
 ("ioc_feeds", "Indicator Feeds", "Threat Intelligence", "📡", "Intelligence feeds and indicator quality.",
  (["Commercial", "Open source", "ISAC", "Government", "Internal", "Partner"], ["feed", "source", "stream"]),
  [S("format", "Format", ["STIX/TAXII", "CSV", "JSON", "MISP"]), S("tlp", "TLP", ["CLEAR", "GREEN", "AMBER", "RED"])],
  [Nm("iocs", "Indicators / day", 10, 90000, 0, ""), Nm("tp", "True positive rate", 5, 95, 0, "%"), Nm("lag", "Latency", 1, 600, 0, "min")], "Feed owner"),
 ("phishing_reports", "Phishing Reports", "Threat Intelligence", "🎣", "User-reported and gateway-detected phishing messages.",
  (["Invoice lure", "Credential harvest", "Payroll scam", "QR code", "Delivery notice", "Executive impersonation"], ["report", "message", "campaign"]),
  [S("channel", "Channel", ["Report button", "Gateway", "Helpdesk", "Partner"]), S("verdict", "Verdict", ["Malicious", "Spam", "Benign", "Under analysis"])],
  [Nm("recipients", "Recipients", 1, 4000, 0, ""), Nm("clicked", "Clicked", 0, 60, 0, "%"), Nm("ttr", "Time to remove", 1, 900, 0, "min")], "Reporter"),
 ("brand_monitoring", "Brand Monitoring", "Threat Intelligence", "🏷️", "Look-alike domains, fake apps and impersonation takedowns.",
  (["Look-alike domain", "Fake app", "Social profile", "Phishing kit page", "Counterfeit portal"], ["finding", "takedown", "case"]),
  [S("platform", "Platform", ["Web", "App store", "Social media", "Marketplace", "Messaging"]), S("takedown", "Takedown", ["Requested", "In progress", "Completed", "Rejected"])],
  [Nm("reach", "Estimated reach", 10, 900000, 0, ""), Nm("days", "Days live", 0, 120, 0, "days"), Nm("sim", "Similarity", 40, 100, 0, "%")], "Brand lead"),
 ("dark_web_mentions", "Dark Web Mentions", "Threat Intelligence", "🕳️", "Credential leaks and mentions found by monitoring services (metadata only).",
  (["Credential dump", "Access sale", "Source leak", "Employee data", "Vendor breach"], ["mention", "listing", "alert"]),
  [S("source", "Source type", ["Forum", "Marketplace", "Paste site", "Chat channel"]), S("handling", "Handling", ["New", "Validated", "Mitigated", "False alarm"])],
  [Nm("records", "Records exposed", 1, 900000, 0, ""), Nm("fresh", "Freshness", 0, 365, 0, "days"), Nm("cred", "Credibility", 5, 100, 0, "%")], "Intel analyst"),
 ("campaigns", "Intrusion Campaigns", "Threat Intelligence", "🗺️", "Tracked campaigns mapped to ATT&CK and local exposure.",
  (["Supply chain", "Help-desk social engineering", "Edge device exploitation", "Cloud token theft", "Wiper activity", "Payment fraud"], ["campaign", "wave", "operation"]),
  [S("stage", "Kill-chain stage", ["Recon", "Delivery", "Exploitation", "Persistence", "Actions on objectives"]), S("exposure", "Our exposure", ["None", "Low", "Medium", "High"])],
  [Nm("ttps", "TTPs", 3, 80, 0, ""), Nm("victims", "Known victims", 1, 900, 0, ""), Nm("detect", "Detections ready", 0, 100, 0, "%")], "Intel analyst"),

 # ---------------- Risk & Compliance ----------------
 ("risk_register", "Risk Register", "Risk & Compliance", "⚖️", "Enterprise cyber risks scored by likelihood and impact.",
  (["Third-party breach", "Insider threat", "Ransomware", "Cloud outage", "Regulatory fine", "Key person loss", "Legacy systems"], ["Risk", "Scenario", "Exposure"]),
  [S("treatment", "Treatment", ["Mitigate", "Transfer", "Accept", "Avoid"]), S("tier", "Tier", ["Low", "Medium", "High", "Extreme"])],
  [Nm("likelihood", "Likelihood", 1, 5, 0, "/5"), Nm("impact", "Impact", 1, 5, 0, "/5"), Nm("exposure", "Annual exposure", 100000, 90000000, 0, "₹")], "Risk owner"),
 ("policies", "Policies", "Risk & Compliance", "📚", "Security policies, standards and review cycles.",
  (["Acceptable use", "Access control", "Incident response", "Encryption", "Backup", "Vendor", "Remote work"], ["policy", "standard", "procedure"]),
  [S("type", "Type", ["Policy", "Standard", "Guideline", "Procedure"]), S("review", "Review", ["Current", "Due", "Overdue"])],
  [Nm("version", "Version", 1, 9, 1, "v"), Nm("ack", "Acknowledged", 30, 100, 0, "%"), Nm("age", "Last review", 0, 900, 0, "days")], "Policy owner"),
 ("audits", "Audits", "Risk & Compliance", "🧾", "Internal and external audits with findings.",
  (["ISO 27001", "SOC 2", "PCI DSS", "RBI cyber", "Internal IT", "Penetration test", "DPDP readiness"], ["audit", "assessment", "review"]),
  [S("type", "Type", ["Internal", "External", "Regulatory", "Customer"]), S("result", "Result", ["Clean", "Minor findings", "Major findings", "Qualified"])],
  [Nm("findings", "Findings", 0, 40, 0, ""), Nm("scope", "Systems in scope", 3, 900, 0, ""), Nm("days", "Duration", 1, 60, 0, "days")], "Lead auditor"),
 ("compliance_controls", "Control Library", "Risk & Compliance", "🧰", "Controls mapped across frameworks with test evidence.",
  (["MFA enforced", "Logging enabled", "Encryption at rest", "Patch SLA", "Backup tested", "Least privilege", "Change approval"], ["control", "safeguard", "requirement"]),
  [S("framework", "Framework", ["ISO 27001", "NIST CSF", "SOC 2", "PCI DSS", "CIS"]), S("test", "Test result", ["Effective", "Partially effective", "Ineffective", "Not tested"])],
  [Nm("evidence", "Evidence items", 0, 40, 0, ""), Nm("maturity", "Maturity", 1, 5, 1, "/5"), Nm("lastTest", "Days since test", 0, 540, 0, "days")], "Control owner"),
 ("vendor_risk", "Vendor Risk", "Risk & Compliance", "🏢", "Third-party security assessments and ratings.",
  (["Payroll SaaS", "Cloud host", "Support outsourcer", "Analytics", "Payment processor", "Printing", "Consultancy"], ["vendor", "supplier", "partner"]),
  [S("tier", "Tier", ["Critical", "High", "Medium", "Low"]), S("assessment", "Assessment", ["Complete", "In progress", "Overdue", "Waived"])],
  [Nm("score", "Security rating", 300, 900, 0, ""), Nm("data", "Records shared", 0, 9000000, 0, ""), Nm("contract", "Contract value", 100000, 90000000, 0, "₹")], "Relationship owner"),
 ("exceptions", "Policy Exceptions", "Risk & Compliance", "🚧", "Approved deviations with expiry and compensating controls.",
  (["Legacy OS", "Unsupported app", "Open port", "Shared account", "Missing MFA", "Unpatched device"], ["exception", "waiver", "deviation"]),
  [S("approver", "Approved by", ["CISO", "IT head", "Risk committee", "Business owner"]), S("expiry", "Expiry state", ["Active", "Expiring", "Expired", "Renewed"])],
  [Nm("days", "Days to expiry", -60, 365, 0, "days"), Nm("risk", "Residual risk", 1, 25, 0, ""), Nm("assets", "Assets covered", 1, 600, 0, "")], "Requester"),
 ("data_assets", "Data Assets", "Risk & Compliance", "🗄️", "Data stores classified by sensitivity and retention.",
  (["Customer PII", "Payment data", "Employee records", "Source code", "Telemetry", "Backups"], ["dataset", "store", "repository"]),
  [S("class", "Classification", ["Public", "Internal", "Confidential", "Restricted"]), S("retention", "Retention", ["1 year", "3 years", "7 years", "Indefinite"])],
  [Nm("size", "Size", 1, 90000, 0, "GB"), Nm("access", "People with access", 1, 900, 0, ""), Nm("masked", "Masked", 0, 100, 0, "%")], "Data steward"),

 # ---------------- Awareness & Resilience ----------------
 ("awareness_campaigns", "Awareness Campaigns", "Awareness & Resilience", "📣", "Security awareness training and communications.",
  (["Password hygiene", "Phishing spotting", "Remote work", "Data handling", "Social engineering", "Mobile safety"], ["Course", "Campaign", "Module"]),
  [S("format", "Format", ["E-learning", "Workshop", "Poster", "Newsletter", "Game"]), S("audience", "Audience", ["All staff", "Developers", "Executives", "Finance", "New joiners"])],
  [Nm("learners", "Learners", 10, 9000, 0, ""), Nm("completion", "Completion", 20, 100, 0, "%"), Nm("score", "Avg score", 40, 100, 0, "")], "Programme lead"),
 ("phishing_simulations", "Phishing Simulations", "Awareness & Resilience", "🧪", "Simulated phishing exercises and click rates.",
  (["Parcel delivery", "HR policy update", "Invoice", "Password reset", "Gift card", "Shared document"], ["Exercise", "Simulation", "Drill"]),
  [S("difficulty", "Difficulty", ["Easy", "Moderate", "Hard"]), S("template", "Template", ["Credential", "Attachment", "Link", "QR", "Callback"])],
  [Nm("sent", "Emails sent", 50, 9000, 0, ""), Nm("click", "Click rate", 1, 45, 1, "%"), Nm("report", "Report rate", 1, 70, 1, "%")], "Programme lead"),
 ("backups", "Backup Jobs", "Awareness & Resilience", "💾", "Backup success, immutability and restore tests.",
  (["Database", "File server", "VM snapshot", "SaaS export", "Config", "Archive"], ["job", "policy", "set"]),
  [S("type", "Type", ["Full", "Incremental", "Differential", "Snapshot"]), S("immutable", "Immutability", ["Locked", "Not locked", "Air-gapped"])],
  [Nm("size", "Size", 1, 90000, 0, "GB"), Nm("rpo", "RPO", 1, 1440, 0, "min"), Nm("restore", "Restore time", 1, 2400, 0, "min")], "Backup admin"),
 ("dr_tests", "DR Exercises", "Awareness & Resilience", "🧯", "Disaster-recovery and tabletop exercises.",
  (["Ransomware tabletop", "Region failover", "Database restore", "Comms outage", "Supply-chain compromise"], ["Exercise", "Drill", "Test"]),
  [S("type", "Type", ["Tabletop", "Simulation", "Full failover", "Walkthrough"]), S("result", "Result", ["Passed", "Passed with gaps", "Failed", "Postponed"])],
  [Nm("participants", "Participants", 4, 120, 0, ""), Nm("rto", "Achieved RTO", 5, 2000, 0, "min"), Nm("actions", "Action items", 0, 30, 0, "")], "Exercise lead"),
 ("change_requests", "Change Requests", "Awareness & Resilience", "🔄", "Security-relevant change approvals and rollbacks.",
  (["Firewall change", "Patch release", "IAM change", "Schema migration", "Certificate renewal", "Agent upgrade"], ["CR", "Change", "Request"]),
  [S("risk", "Risk", ["Low", "Medium", "High"]), S("state", "Stage", ["Requested", "Approved", "Implemented", "Rolled back", "Rejected"])],
  [Nm("window", "Window", 0.25, 12, 2, "h"), Nm("systems", "Systems", 1, 120, 0, ""), Nm("approvals", "Approvals", 1, 5, 0, "")], "Requester"),
 ("security_budget", "Security Budget", "Awareness & Resilience", "💰", "Spend by programme versus plan.",
  (["Tooling", "Staffing", "Training", "Consulting", "Insurance", "Audit fees", "Incident reserve"], ["FY plan", "Budget", "Forecast"]),
  [S("category", "Category", ["Capex", "Opex", "People", "Services"]), S("review", "Review", ["On track", "Overspend", "Underspend", "Closed"])],
  [Nm("planned", "Planned", 50000, 90000000, 0, "₹"), Nm("actual", "Actual", 40000, 95000000, 0, "₹"), Nm("variance", "Variance", -30, 40, 1, "%")], "Budget owner"),
]

KEEP = ["security_alerts", "incidents", "playbooks", "detection_rules", "log_sources",
        "assets", "vulnerabilities", "patch_jobs", "certificates",
        "user_accounts", "privileged_access", "access_reviews",
        "firewall_rules", "endpoints",
        "threat_actors", "phishing_reports",
        "risk_register", "audits", "compliance_controls", "vendor_risk"]
SPEC = [x for x in SPEC if x[0] in KEEP]
assert len(SPEC) == len(KEEP) == 20, (len(SPEC), len(KEEP))
SPEC = [("user_accounts" == x[0] and (x[0], "Workforce Accounts") + x[2:]) or x for x in SPEC]

START = datetime.date(2024, 1, 1)
SPAN = (datetime.date(2026, 12, 10) - START).days


def rnd_date(r):
    return (START + datetime.timedelta(days=r.randint(0, SPAN))).isoformat()


def prefix_of(mid):
    return mid.replace("_", "")[:3].upper()


def build_fields(spec):
    mid, title, group, icon, desc, words, sels, nums, owner = spec
    f = [
        {"key": "code", "label": "Code", "type": "text", "required": True, "table": True},
        {"key": "name", "label": "Name", "type": "text", "required": True, "table": True},
        {"key": "zone", "label": "Region", "type": "select", "options": ZONES, "table": True},
        {"key": "owner", "label": owner, "type": "text", "required": True, "table": False},
    ]
    for k, l, o in sels:
        f.append({"key": k, "label": l, "type": "select", "options": o, "table": True, "badge": True})
    f.append({"key": "status", "label": "Status", "type": "select", "options": STATUS, "table": True})
    for i, (k, l, lo, hi, d, u) in enumerate(nums):
        e = {"key": k, "label": l, "type": "number", "min": lo, "max": hi, "required": True, "table": i < 2}
        if u:
            e["unit"] = u
        f.append(e)
    f.append({"key": "date", "label": "Date", "type": "date", "table": True})
    f.append({"key": "verified", "label": "Verified", "type": "bool", "table": False})
    return f


def gen_rows(spec, n):
    mid, title, group, icon, desc, words, sels, nums, owner = spec
    r = random.Random(mid)
    pre = prefix_of(mid)
    rows = []
    for i in range(1, n + 1):
        row = {"id": i, "code": "%s-%04d" % (pre, i),
               "name": "%s %s %d" % (r.choice(words[0]), r.choice(words[1]), r.randint(1, 99)),
               "zone": r.choice(ZONES),
               "owner": "%s %s" % (r.choice(FIRST), r.choice(LAST))}
        for k, l, o in sels:
            row[k] = r.choice(o)
        row["status"] = r.choices(STATUS, weights=[45, 20, 22, 9, 4])[0]
        for k, l, lo, hi, d, u in nums:
            v = r.uniform(lo, hi)
            row[k] = round(v, d) if d else int(round(v))
        row["date"] = rnd_date(r)
        row["verified"] = r.random() < 0.72
        rows.append(row)
    return rows


def js(o, indent=1):
    return json.dumps(o, indent=indent, ensure_ascii=False)


def module_js(spec, fields, n):
    mid, title, group, icon, desc, words, sels, nums, owner = spec
    pre = prefix_of(mid)
    out = []
    w = out.append
    w("/* SentinelOps module: %s (generated by tools/generate.py) */" % title)
    w("(function (A) {")
    w("  'use strict';")
    w("  A.register({")
    w("    id: %s," % js(mid))
    w("    title: %s," % js(title))
    w("    group: %s," % js(group))
    w("    icon: %s," % js(icon))
    w("    desc: %s," % js(desc))
    w("    prefix: %s," % js(pre))
    w("    seedCount: %d," % n)
    w("    titleField: 'name',")
    w("    searchKeys: ['code', 'name', 'zone', 'owner'],")
    w("    fields: " + js(fields, 2).replace("\n", "\n    ") + ",")
    w("  });")
    w("  var M = A.modules[%s];" % js(mid))
    w("")
    # insights
    w("  M.insights = function (rows) {")
    w("    var cards = [{ label: 'Total records', value: A.fmt(rows.length) }];")
    w("    var charts = [];")
    w("    var active = rows.filter(function (r) { return r.status === 'Active'; }).length;")
    w("    cards.push({ label: 'Active', value: A.fmt(active) + ' (' + (rows.length ? Math.round(active * 100 / rows.length) : 0) + '%)' });")
    w("    var verified = rows.filter(function (r) { return r.verified; }).length;")
    w("    cards.push({ label: 'Verified', value: A.fmt(verified) + ' (' + (rows.length ? Math.round(verified * 100 / rows.length) : 0) + '%)' });")
    for k, l, lo, hi, d, u in nums:
        w("    (function () {")
        w("      var s = A.stats(rows, %s);" % js(k))
        w("      cards.push({ label: 'Avg %s%s', value: A.fmt(s.avg) });" % (l, " (" + u + ")" if u else ""))
        w("    })();")
    for k, l, o in sels[:1]:
        w("    (function () {")
        w("      var t = A.top(A.countBy(rows, %s), 8);" % js(k))
        w("      charts.push({ type: 'bar', title: 'Records by %s', labels: t.labels, values: t.values });" % l)
        w("    })();")
    w("    (function () {")
    w("      var t = A.top(A.countBy(rows, 'status'), 6);")
    w("      charts.push({ type: 'doughnut', title: 'Status mix', labels: t.labels, values: t.values });")
    w("    })();")
    k0 = nums[0]
    w("    (function () {")
    w("      var g = A.groupAgg(rows, 'zone', %s, 'avg');" % js(k0[0]))
    w("      var keys = Object.keys(g).sort(function (a, b) { return g[b] - g[a]; }).slice(0, 8);")
    w("      charts.push({ type: 'bar', title: 'Avg %s by zone', labels: keys, values: keys.map(function (k) { return Math.round(g[k] * 100) / 100; }) });" % k0[1])
    w("    })();")
    w("    (function () {")
    w("      var m = A.monthly(rows, 'date', 18);")
    w("      charts.push({ type: 'line', title: 'Records per month', labels: m.labels, values: m.values });")
    w("    })();")
    w("    return { cards: cards, charts: charts };")
    w("  };")
    w("")
    # validate
    w("  M.validate = function (rec) {")
    w("    var errs = [];")
    w("    if (rec.code && !/^[A-Z0-9-]{3,16}$/i.test(rec.code)) errs.push({ key: 'code', msg: 'Use 3-16 letters, digits or dashes' });")
    w("    if (rec.name && rec.name.length < 3) errs.push({ key: 'name', msg: 'Name must be at least 3 characters' });")
    w("    if (rec.owner && rec.owner.length < 2) errs.push({ key: 'owner', msg: 'Enter a valid name' });")
    for k, l, lo, hi, d, u in nums:
        w("    if (rec[%s] !== null && rec[%s] !== undefined && rec[%s] !== '' && (Number(rec[%s]) < %s || Number(rec[%s]) > %s)) {" % (js(k), js(k), js(k), js(k), lo, js(k), hi))
        w("      errs.push({ key: %s, msg: '%s must be between %s and %s' });" % (js(k), l, lo, hi))
        w("    }")
    w("    return errs;")
    w("  };")
    w("")
    # alerts (z-score)
    w("  M.alerts = function (rows) {")
    w("    var found = [];")
    for k, l, lo, hi, d, u in nums:
        w("    (function () {")
        w("      var s = A.stats(rows, %s);" % js(k))
        w("      if (!s.sd) return;")
        w("      for (var i = 0; i < rows.length && found.length < 40; i++) {")
        w("        var z = (Number(rows[i][%s]) - s.avg) / s.sd;" % js(k))
        w("        if (Math.abs(z) > 2.6) found.push({ id: rows[i].id, title: rows[i].name || rows[i].code, msg: '%s is ' + (z > 0 ? 'unusually high' : 'unusually low') + ' (z=' + z.toFixed(1) + ')' });" % l)
        w("      }")
        w("    })();")
    w("    var seen = {};")
    w("    return found.filter(function (f) { var k = f.id + f.msg; if (seen[k]) return false; seen[k] = 1; return true; });")
    w("  };")
    w("})(window.Sec);")
    return "\n".join(out) + "\n"


DEMO_USERS = [
    ("u1", "Aarav Mehta", "admin@sentinelops.demo", "admin", "Admin@123", False),
    ("u2", "Priya Nair", "analyst@sentinelops.demo", "analyst", "Analyst@123", False),
    ("u3", "Rohan Das", "analyst2@sentinelops.demo", "analyst", "Analyst@456", False),
    ("u4", "Kiran Rao", "engineer@sentinelops.demo", "engineer", "Engineer@123", False),
    ("u5", "Sana Iqbal", "auditor@sentinelops.demo", "auditor", "Auditor@123", False),
    ("u6", "Old Contractor", "contractor@sentinelops.demo", "analyst", "Contract@123", True),
    ("u7", "Meera Joshi", "meera.joshi@sentinelops.demo", "engineer", "Meera@1234", False, True),
]


def write_users():
    import hashlib
    users, demo = [], []
    for row in DEMO_USERS:
        uid, name, email, role, pw, disabled = row[:6]
        pending = len(row) > 6 and row[6]
        salt = hashlib.sha256(("salt-" + uid).encode()).hexdigest()[:12]
        h = hashlib.sha256((salt + ":" + pw).encode("utf-8")).hexdigest()
        users.append({"id": uid, "name": name, "email": email, "role": role, "salt": salt, "hash": h,
                      "disabled": disabled, "lastLogin": None, "created": 1767225600000})
        if pending:
            users[-1].update({"pending": True, "requestedRole": role, "note": "Joining the vulnerability team"})
        if not disabled and not pending:
            demo.append({"role": role, "email": email, "password": pw})
    body = "/* Demo accounts (generated). Passwords are stored salted + SHA-256 hashed; plain text only appears in DEMO_ACCOUNTS for the sign-in helper. */\n"
    body += "window.SEED_USERS = " + json.dumps(users, indent=1) + ";\n"
    body += "window.DEMO_ACCOUNTS = " + json.dumps(demo, indent=1) + ";\n"
    with open(os.path.join(ROOT, "js/core/users-seed.js"), "w", encoding="utf-8") as fh:
        fh.write(body)


def main():
    for sub in ("js/modules", "js/data"):
        d = os.path.join(ROOT, sub)
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):
            os.remove(os.path.join(d, f))
    total_lines = 0
    for spec in SPEC:
        fields = build_fields(spec)
        mid = spec[0]
        rows = gen_rows(spec, N)
        with open(os.path.join(ROOT, "js/modules", mid + ".js"), "w", encoding="utf-8") as fh:
            fh.write(module_js(spec, fields, N))
        body = ",\n".join(json.dumps(r, indent=1, ensure_ascii=False) for r in rows)
        data = "/* SentinelOps seed data: %s (%d synthetic records) */\nwindow.SEED = window.SEED || {};\nwindow.SEED[%s] = [\n%s\n];\n" % (mid, N, json.dumps(mid), body)
        with open(os.path.join(ROOT, "js/data", mid + ".js"), "w", encoding="utf-8") as fh:
            fh.write(data)
        total_lines += data.count("\n")

    write_users()
    scripts = ["js/core/utils.js", "js/core/store.js", "js/core/charts.js", "js/core/ui.js",
               "js/core/users-seed.js", "js/core/auth.js",
               "js/core/pages-module.js", "js/core/pages-other.js", "js/core/dashboards.js", "js/core/pages-auth.js"]
    scripts += ["js/modules/%s.js" % s[0] for s in SPEC]
    scripts += ["js/core/app.js"]
    tags = "\n".join('  <script src="%s"></script>' % s for s in scripts)
    html = """<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SentinelOps</title>
  <meta name="description" content="Security operations and cyber risk platform">
  <link rel="icon" href="data:image/svg+xml,%%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%%3E%%3Ctext y='.9em' font-size='90'%%3E%%F0%%9F%%9B%%A1%%3C/text%%3E%%3C/svg%%3E">
  <link rel="stylesheet" href="css/app.css">
</head>
<body>
  <div id="app">
    <aside id="sidebar" aria-label="Main navigation"></aside>
    <div id="main">
      <header id="topbar"></header>
      <main id="view" tabindex="-1"></main>
    </div>
  </div>
  <div id="toasts" aria-live="polite"></div>
  <div id="modal-root"></div>
  <noscript>SentinelOps needs JavaScript enabled.</noscript>
%s
</body>
</html>
""" % tags
    with open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(html)
    print("modules:", len(SPEC), "records/module:", N, "seed-data lines:", total_lines)


if __name__ == "__main__":
    main()
