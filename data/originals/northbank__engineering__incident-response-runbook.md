---
title: Northbank Incident Response and On-Call Runbook
document owner: Technology Risk
status: Current
effective: 2026-04-01
classification: Confidential
note: Fictional document written for a software demo. Not real company policy.
---

# 1. When to use this runbook

Use this runbook when a Northbank service is down, slow, giving wrong results or at risk of exposing information. It tells the on-call engineer, the incident commander and the communications lead what to do and in what order. It does not explain how each service works; service pages in the engineering wiki do that.

If you are not sure whether something is an incident, treat it as one. Closing an incident early costs a few minutes. Starting late can cost hours.

# 2. Severity levels

| Level | Meaning | Examples |
|---|---|---|
| SEV1 | Customers cannot make payments or sign in to online banking | Payments platform down, sign-in failing for more than 10 percent of customers |
| SEV2 | One important service is degraded | Slow transfers, mobile deposits failing, one region of branches offline |
| SEV3 | No customer impact | A failed batch job with time to rerun, a full disk on a test system |

The incident commander can raise or lower the level at any time. Raise it when in doubt. Write down the reason for every change of level.

# 3. Response times

| Level | Acknowledge within | Status update every | Commander required |
|---|---|---|---|
| SEV1 | 10 minutes | 20 minutes | Yes |
| SEV2 | 30 minutes | 60 minutes | Yes |
| SEV3 | Next working day | Daily | No |

If the first on-call engineer does not acknowledge in time, the page goes to the second engineer, and then to the engineering manager. A page is acknowledged by a person, never by an automatic reply.

# 4. Roles during an incident

## 4.1 On-call engineer
Acknowledges the page, checks that the problem is real, sets the first severity level and opens the incident channel. Stays responsible until an incident commander takes over by saying so in the channel.

## 4.2 Incident commander
Runs the response and does not fix the problem personally. Assigns work, keeps the timeline and decides when to escalate. For a SEV1, the commander is one of the trained people on the Technology Risk rota. A commander is replaced after 6 hours to avoid tired decisions.

## 4.3 Communications lead
Writes status updates for staff and customers. Uses plain words, says what is known and what is not, and never guesses at a cause or a repair time.

## 4.4 Scribe
Records times, decisions and commands in the channel. The review in section 9 depends on this record.

# 5. The first fifteen minutes

1. Acknowledge the page in BellTower.
2. Open an incident channel named with the date and a short description.
3. Look at the service dashboard and the last three releases. A recent release is the most common cause.
4. If a release looks likely, roll it back first and investigate afterwards.
5. Set the severity level and page an incident commander for a SEV1 or SEV2.
6. Post the first update, even if it only says that the team is looking.

Do not restart a database, delete data or change firewall rules in the first fifteen minutes without a second engineer watching.

# 6. Escalation

## 6.1 Inside the company
Regulatory Affairs must be told about every SEV1 within 2 hours of detection, so that it can decide whether OSFI has to be notified. Engineers never contact a regulator themselves. The Chief Information Officer is phoned for any SEV1 that lasts longer than 30 minutes. Financial Crime is told if payment screening is affected, because payments must not be released without screening.

## 6.2 Suppliers
Open a ticket with the supplier at the highest level and phone the account manager. Record the ticket number in the channel. Do not wait for the supplier before trying a workaround.

## 6.3 Security incidents
If you suspect an attacker, say so in the channel and page the security desk. Move the discussion to the private security channel. Do not switch off affected machines, because memory may hold evidence.

# 7. Talking to customers

The status page is updated within 25 minutes of a SEV1 being declared. Updates follow the schedule in section 3, even when there is nothing new. The final message says what happened, what was affected and what customers need to do, if anything.

Support agents receive the same text at the same time. Nobody promises compensation during an incident. Requests from journalists go to Communications.

# 8. Playbooks

## 8.1 A bad release
Check the release list. Start the rollback from ShipYard. Confirm that error rates return to normal within ten minutes. Lock further releases of that service until the review is done.

## 8.2 Database overload
Look for long-running queries and a sudden rise in connections. Stop the newest reporting job first. Move read traffic to the replica. Adding capacity is the last step, because it hides the cause.

## 8.3 Expired certificate
Renew the certificate through the certificate service. Do not turn off certificate checking as a workaround, not even for a few minutes. Search for other certificates that expire within 30 days.

## 8.4 Lost region
Decide within 45 minutes whether to move payments to the second data centre. The move needs approval from the incident commander and the head of Payments. Tell the Bank's settlement team before traffic is moved, so that no payment is sent twice.

## 8.5 Queue is growing
Check whether workers are running and whether one message fails again and again. Move a message that has failed five times to the dead-letter queue. Restart workers one at a time. Jobs are safe to run twice, so a repeat is not an emergency.

## 8.6 Search returns the wrong documents
Turn off the assistant for the affected group first, and investigate afterwards. Check the last index build, the permission filter and recent document deletions. If someone may have seen a document they should not have, treat it as a security incident.

# 9. After the incident

## 9.1 Closing
The commander closes the incident when the service has been stable for 60 minutes and customers have been told. Temporary changes are listed with an owner and a removal date.

## 9.2 Review
A written review is due within 5 working days of a SEV1 or SEV2. The review names causes, not people. It covers the timeline, what customers experienced, why the problem was not found earlier and what will change. Reviews of a SEV1 are presented to the Technology Risk Committee.

## 9.3 Actions
Actions are tracked in the Beacon register. Each action has one owner and a date. Actions from a SEV1 are finished within 45 days. An overdue action is raised with the owner's director.

# 10. On-call rules

## 10.1 Rota
Engineers are on call for one week at a time, at most once every 5 weeks. The rota is published 6 weeks ahead. New engineers shadow two shifts before they are on call alone.

## 10.2 Pay and rest
On-call pay is $390 per week, plus $65 for each page answered between 10:00 PM and 6:00 AM. After a night with more than two hours of work, the engineer starts late the next day without using vacation.

## 10.3 Handover
The outgoing engineer writes a short note about open problems, risky changes planned for the week and noisy alerts. The incoming engineer confirms that paging works by sending a test page.

# 11. Releases and change freeze

Production releases happen on Tuesdays and Thursdays from 8:00 PM Eastern Time. Every change needs two approvers, and at least one must be outside the author's team. A release outside the window needs approval from the Change Board. Every release plan includes a rollback that takes 15 minutes or less.

No production changes are made between November 20 and January 5. Only fixes for a SEV1 are allowed during the freeze, and each one is reviewed the next working day.

# Appendix A. Message templates

**First update:** We are investigating a problem with [service]. Some customers may see [effect]. The next update is at [time].

**Progress update:** We have found the cause of the problem with [service] and are working on a fix. The next update is at [time].

**Resolved:** The problem with [service] ended at [time]. We are sorry for the disruption. You do not need to take any action.

# Appendix B. Contacts

| Team | How to reach them | Hours |
|---|---|---|
| Security desk | Extension 5999 | Always |
| Service desk | Extension 5000 | Always |
| Regulatory Affairs | Extension 5120 | 7:00 AM to 7:00 PM, on call at other times |
| Payments operations | Extension 5188 | Always |
