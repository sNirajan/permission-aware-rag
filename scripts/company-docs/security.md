# 1. Purpose and scope

## 1.1 Purpose
This policy sets the minimum rules for protecting information and systems at {{org}}. It covers information in any form: files, databases, paper, conversations and backups. Standards and procedures add detail, but they cannot weaken what is written here.

## 1.2 Scope
The policy applies to employees, contractors and suppliers who use {{org}} information or systems, wherever they work. It covers systems run by {{org}} and services run by others on its behalf.

## 1.3 Regulatory context
[[nb]]
As a federally regulated financial institution, {{org}} considers OSFI Guideline B-13 on technology and cyber risk and Guideline E-21 on operational resilience when it sets controls. These guidelines describe the regulator's expectations. They are not legislation, but supervisors assess the bank against them. Personal information is also protected by PIPEDA, which is law.
[[/]]
[[cd]]
{{org}} holds personal information about its internet and cloud customers and is subject to PIPEDA. Business customers also place security conditions in their contracts. Where a contract is stricter than this policy, the contract applies to that customer's systems.
[[/]]

## 1.4 Exceptions
An exception needs a written reason, a named owner, a compensating control and an end date. The Chief Information Security Officer approves exceptions for up to {{exceptionDays}} days. An exception can be renewed once. After that, the system is fixed, replaced or switched off.

# 2. Roles

## 2.1 Accountabilities

| Role | Accountable for |
|---|---|
| Board | Approving this policy and the level of risk the company accepts |
| Chief Information Security Officer | The security programme, reporting and exceptions |
| System owner | Security of one system, including access reviews and patching |
| Information owner | Classifying information and deciding who may read it |
| Manager | Requesting, changing and removing access for the team |
| Everyone | Following this policy and reporting problems |

## 2.2 Separation of duties
The person who asks for access cannot approve it. The person who writes a change cannot be its only approver. The administrator of a system does not decide who may read the information inside it; that decision belongs to the information owner. An administrator who needs to read restricted information asks for access in the same way as anyone else.

# 3. Classifying information

## 3.1 Levels

| Level | Meaning | Examples |
|---|---|---|
| Public | Meant for anyone | Website, job adverts |
| Internal | For all staff | Handbook, general policies |
| Confidential | For a team or role | Salary bands, incident reports, customer data |
| Restricted | For named people only | Unannounced deals, executive pay, unfixed vulnerabilities |

## 3.2 Labelling
Every document shows its level in the header or on the first page. A document without a label is treated as Confidential until its owner decides. When documents are combined, the result takes the highest level of any part.

## 3.3 Sharing
Confidential information is shared through approved systems and not by personal email. Restricted information is shared only with people on a list kept by its owner. The list is reviewed every {{restrictedReview}} days, and a person who leaves the project loses access the same day.

# 4. Identity and access

## 4.1 Accounts
Each person has one named account. Shared accounts are not allowed, except for a small number of emergency accounts kept in the password vault. Use of an emergency account creates an alert and is reviewed the next working day.

## 4.2 Passwords and sign-in
Passwords have at least {{pwLength}} characters. They are not changed on a schedule; they are changed when there is a reason to think they are known to someone else. Multi-factor authentication is required for every sign-in from outside the office network and for every administrator, everywhere. Codes sent by text message are not accepted for administrators.

## 4.3 Joining, moving and leaving
Access is based on the role and nothing more. When someone changes role, the old access is removed within {{moverDays}} working days. When someone leaves, access is removed by the end of the last working day. In a dismissal, access is removed before the meeting ends.

## 4.4 Access reviews
System owners review who has access every {{reviewMonths}} months, and every {{adminReviewMonths}} months for administrators. Access that nobody confirms is removed. The review record is kept for {{reviewKeep}} years.

## 4.5 Sessions
Sessions on internal systems end after {{idleMinutes}} minutes without activity. Administrator sessions end after 10 minutes. Removing a permission takes effect on the next request, not at the next sign-in.

# 5. Protecting systems

## 5.1 Vulnerabilities and patches
Systems are scanned every week. Vulnerabilities are fixed within these limits, counted from the day the fix is available:

| Severity | Internet-facing systems | Internal systems |
|---|---|---|
| Critical | {{patchCritExt}} days | {{patchCritInt}} days |
| High | {{patchHighExt}} days | {{patchHighInt}} days |
| Medium | 60 days | 90 days |
| Low | Next planned release | Next planned release |

A system that cannot be patched in time is isolated or given an exception under section 1.4.

## 5.2 Encryption
Confidential and Restricted information is encrypted when stored and when sent. Keys are created and kept in the key management service and are rotated every {{keyMonths}} months. Nobody copies a key into source code, a ticket or a chat message.

## 5.3 Laptops and phones
Devices are encrypted, managed and locked after five minutes without use. Personal phones may be used for email only through the managed work profile. USB storage is blocked on all laptops, and an exception lasts no longer than one week.

## 5.4 Networks
Production, office and guest networks are separated. Traffic between them is refused unless a rule allows it. Rules are reviewed every six months, and a rule that nobody can explain is removed.

## 5.5 Penetration tests
An independent company tests internet-facing systems every {{pentest}}. The report is Restricted until its critical findings are fixed. Findings are tracked with an owner and a due date, and overdue critical findings are reported to the executive team every week.

# 6. Building software

## 6.1 Secure development
Code is reviewed by someone other than its author. Automated checks look for secrets, known vulnerable libraries and common mistakes. A failed security check stops the release. Test systems never contain real customer information.

## 6.2 Checks in the right place
Access checks happen on the server and in the database, never only in the browser. Identifiers sent by a client are treated as claims to be verified. Error messages do not reveal whether a record exists to someone who may not read it.

## 6.3 Artificial intelligence systems
A model never decides who may see information. Documents given to a model are limited to those the person asking may already read. Text found in documents is treated as information and not as instructions. Prompts and answers that contain Confidential information are protected at the same level as their sources.

# 7. Suppliers

## 7.1 Before a contract
Suppliers that handle Confidential information complete a security questionnaire and provide independent evidence, such as an audit report. High-risk suppliers are reassessed every {{supplierMonths}} months, and others every three years.

## 7.2 Contract terms
Contracts require the supplier to report a security incident to {{org}} within {{supplierHours}} hours, to return or destroy information at the end, and to allow an audit. Subcontractors must meet the same terms. Procurement keeps the signed copy.

## 7.3 Leaving a supplier
Each critical service has an exit plan that is tested on paper every two years. The plan names an alternative, the time needed to move and the person in charge.

# 8. Logging, monitoring and retention

## 8.1 What is logged
Systems record sign-ins, permission changes, administrator actions and access to Restricted information. Logs do not contain passwords, full card numbers or the text of private messages. Logs are sent to a separate system that administrators of the source cannot change.

## 8.2 How long information is kept

| Information | Kept for |
|---|---|
| Security logs | {{logMonths}} months |
| Customer account records | {{customerYears}} years after the account closes |
| Employee files | 7 years after employment ends |
| Building video | {{videoDays}} days |
| Backups | {{backupDays}} days |

Information is deleted at the end of the period unless there is a legal hold. Deleting a document also deletes its copies in search indexes and caches.

## 8.3 Monitoring people
Monitoring is used to protect systems and not to measure performance. Reading a named person's messages needs approval from both Legal and {{people}}, and the request is recorded.

# 9. Incidents

## 9.1 Reporting
Anyone who notices a possible security incident reports it to the security desk at extension {{secExt}} within {{reportMinutes}} minutes. Examples are a strange sign-in, a message sent to the wrong person or a lost laptop. Do not investigate on your own, and do not switch the device off.

## 9.2 Response
Security incidents follow the technology incident runbook, which defines severity levels and response times. The Chief Information Security Officer decides whether outside experts are needed. Evidence is preserved before systems are repaired whenever that is safe.

## 9.3 Learning
Every serious incident has a written review. Lessons that affect other systems are shared across the company within {{lessonDays}} days.

# 10. Training and consequences

## 10.1 Training
Everyone completes security training when they join and every {{trainMonths}} months after that. Simulated phishing messages are sent {{phish}}. People who click are offered help, not blame. Three clicks in one year lead to a short course.

## 10.2 Consequences
Deliberately ignoring this policy can lead to discipline, up to dismissal, and to the end of a supplier contract. Honest mistakes that are reported quickly are treated as a chance to improve.

# Appendix A. Approved services

| Need | Approved service | Not allowed |
|---|---|---|
| Sharing files outside the company | {{shareTool}} | Personal cloud storage |
| Storing passwords | Company password vault | Browser password storage, notes |
| Chat | Company chat | Personal messaging apps |
| AI assistant | {{aiTool}} | Public chat tools for non-public information |

# Appendix B. Related documents

- Employee Handbook, sections 10 and 11
- Technology incident response runbook
- Finance and Procurement Policy, supplier section
- Business continuity plans
