---
title: Cedarline Incident Response and On-Call Runbook
document owner: Site Reliability
status: Current
effective: 2026-05-01
classification: Confidential
note: Fictional document written for a software demo. Not real company policy.
---

# 1. When to use this runbook

Use this runbook when a Cedarline service is down, slow, giving wrong results or at risk of exposing information. It tells the on-call engineer, the incident commander and the communications lead what to do and in what order. It does not explain how each service works; service pages in the engineering wiki do that.

If you are not sure whether something is an incident, treat it as one. Closing an incident early costs a few minutes. Starting late can cost hours.

# 2. Severity levels

| Level | Meaning | Examples |
|---|---|---|
| SEV1 | A whole region is offline, or customer data is exposed | Halifax region unreachable, storage bucket open to the internet |
| SEV2 | One product is degraded | Customer portal slow, new virtual machines failing to start |
| SEV3 | No customer impact | A failed backup with time to rerun, a noisy alert |

The incident commander can raise or lower the level at any time. Raise it when in doubt. Write down the reason for every change of level.

# 3. Response times

| Level | Acknowledge within | Status update every | Commander required |
|---|---|---|---|
| SEV1 | 5 minutes | 30 minutes | Yes |
| SEV2 | 25 minutes | 90 minutes | Yes |
| SEV3 | Next working day | Daily | No |

If the first on-call engineer does not acknowledge in time, the page goes to the second engineer, and then to the engineering manager. A page is acknowledged by a person, never by an automatic reply.

# 4. Roles during an incident

## 4.1 On-call engineer
Acknowledges the page, checks that the problem is real, sets the first severity level and opens the incident channel. Stays responsible until an incident commander takes over by saying so in the channel.

## 4.2 Incident commander
Runs the response and does not fix the problem personally. Assigns work, keeps the timeline and decides when to escalate. For a SEV1, the commander is one of the trained people on the Site Reliability rota. A commander is replaced after 4 hours to avoid tired decisions.

## 4.3 Communications lead
Writes status updates for staff and customers. Uses plain words, says what is known and what is not, and never guesses at a cause or a repair time.

## 4.4 Scribe
Records times, decisions and commands in the channel. The review in section 9 depends on this record.

# 5. The first fifteen minutes

1. Acknowledge the page in Klaxon.
2. Open an incident channel named with the date and a short description.
3. Look at the service dashboard and the last three releases. A recent release is the most common cause.
4. If a release looks likely, roll it back first and investigate afterwards.
5. Set the severity level and page an incident commander for a SEV1 or SEV2.
6. Post the first update, even if it only says that the team is looking.

Do not restart a database, delete data or change firewall rules in the first fifteen minutes without a second engineer watching.

# 6. Escalation

## 6.1 Inside the company
If customer data may be exposed, the incident commander pages the Privacy Office immediately and uses the code word LANTERN in the page. The Privacy Office decides whether a breach must be reported. The Chief Technology Officer is phoned for any SEV1 that lasts longer than 60 minutes. Sales is told when a customer with a service credit in its contract is affected.

## 6.2 Suppliers
Open a ticket with the supplier at the highest level and phone the account manager. Record the ticket number in the channel. Do not wait for the supplier before trying a workaround.

## 6.3 Security incidents
If you suspect an attacker, say so in the channel and page the security desk. Move the discussion to the private security channel. Do not switch off affected machines, because memory may hold evidence.

# 7. Talking to customers

The status page is updated within 10 minutes of a SEV1 being declared. Updates follow the schedule in section 3, even when there is nothing new. The final message says what happened, what was affected and what customers need to do, if anything.

Support agents receive the same text at the same time. Nobody promises compensation during an incident. Requests from journalists go to Communications.

# 8. Playbooks

## 8.1 A bad release
Check the release list. Start the rollback from Launchpad. Confirm that error rates return to normal within ten minutes. Lock further releases of that service until the review is done.

## 8.2 Database overload
Look for long-running queries and a sudden rise in connections. Stop the newest reporting job first. Move read traffic to the replica. Adding capacity is the last step, because it hides the cause.

## 8.3 Expired certificate
Renew the certificate through the certificate service. Do not turn off certificate checking as a workaround, not even for a few minutes. Search for other certificates that expire within 30 days.

## 8.4 Lost region
Decide within 20 minutes whether to move customers from Halifax to Kamloops, or the other way round. The move needs approval from the incident commander only. Customer virtual machines restart in the other region with new addresses, so the portal shows a notice.

## 8.5 Queue is growing
Check whether workers are running and whether one message fails again and again. Move a message that has failed five times to the dead-letter queue. Restart workers one at a time. Jobs are safe to run twice, so a repeat is not an emergency.

## 8.6 Search returns the wrong documents
Turn off the assistant for the affected group first, and investigate afterwards. Check the last index build, the permission filter and recent document deletions. If someone may have seen a document they should not have, treat it as a security incident.

# 9. After the incident

## 9.1 Closing
The commander closes the incident when the service has been stable for 30 minutes and customers have been told. Temporary changes are listed with an owner and a removal date.

## 9.2 Review
A written review is due within 3 working days of a SEV1 or SEV2. The review names causes, not people. It covers the timeline, what customers experienced, why the problem was not found earlier and what will change. Reviews are published to all engineers, and the best one each quarter is presented at the team week.

## 9.3 Actions
Actions are tracked in the Waypoint board. Each action has one owner and a date. Actions from a SEV1 are finished within 30 days. An overdue action is raised with the owner's director.

# 10. On-call rules

## 10.1 Rota
Engineers are on call for one week at a time, at most once every 6 weeks. The rota is published 8 weeks ahead. New engineers shadow two shifts before they are on call alone.

## 10.2 Pay and rest
On-call pay is $475 per week, plus $90 for each page answered between 10:00 PM and 6:00 AM. After a night with more than two hours of work, the engineer starts late the next day without using vacation.

## 10.3 Handover
The outgoing engineer writes a short note about open problems, risky changes planned for the week and noisy alerts. The incoming engineer confirms that paging works by sending a test page.

# 11. Releases and change freeze

Teams release on any weekday before 3:00 PM Pacific Time. Every change needs one approver. Automatic rollback starts if the error rate stays above 2 percent for 5 minutes.

No production changes are made between December 15 and January 2. Only fixes for a SEV1 are allowed during the freeze, and each one is reviewed the next working day.

# Appendix A. Message templates

**First update:** We are investigating a problem with [service]. Some customers may see [effect]. The next update is at [time].

**Progress update:** We have found the cause of the problem with [service] and are working on a fix. The next update is at [time].

**Resolved:** The problem with [service] ended at [time]. We are sorry for the disruption. You do not need to take any action.

# Appendix B. Contacts

| Team | How to reach them | Hours |
|---|---|---|
| Security desk | Extension 4999 | Always |
| Service desk | Extension 4000 | Always |
| Privacy Office | Extension 4417 | 8:00 AM to 6:00 PM, on call at other times |
| Network operations | Extension 4460 | Always |
