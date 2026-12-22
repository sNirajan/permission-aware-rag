# 1. About this manual

## 1.1 Purpose
This manual describes how Cedarline runs its data centres and network, supports customers, protects personal information and recovers from disruption. It is written for operations technicians, support agents and the Privacy Office.

## 1.2 Responsibilities
The director of Infrastructure Operations owns the manual. Site managers in Halifax and Kamloops are responsible for following it. The Privacy Office owns section 6. Changes are announced in the operations channel at least two weeks ahead.

## 1.3 Law and our own rules
Privacy rules in section 6 are based on PIPEDA. Several of our own deadlines are shorter than the legal ones, so that there is time to correct a mistake. Meeting only the legal deadline is not enough.

# 2. Data centre access

## 2.1 Who may enter
Only people on the site list may enter without an escort. The list is approved by the site manager every month. Being an employee is not enough. Visitors are escorted at all times, and one host may escort at most {{escort}} visitors.

## 2.2 Badges
Entry needs a badge and a fingerprint. Badges stop working after 60 days without use. A lost badge is reported within one hour. Sharing a badge leads to the immediate loss of access for both people.

## 2.3 Deliveries and equipment
Deliveries are booked one working day ahead. Equipment is scanned when it arrives and when it leaves. Disks never leave the building: failed disks are destroyed on site, and the serial number is recorded.

## 2.4 Working inside
Work on live equipment is done by two people. Food and drink stay outside the server rooms. Photographs need the site manager's permission. Every cable is labelled at both ends before the job is closed.

# 3. Power, cooling and maintenance

## 3.1 Operating limits

| Measure | Normal range | Call the site manager |
|---|---|---|
| Room temperature | 20 to 25 degrees | Above 27 degrees |
| Humidity | 40 to 60 percent | Below 30 or above 70 percent |
| Generator fuel | More than 80 percent | Below 60 percent |
| Battery load | Less than 70 percent | Above 85 percent |

## 3.2 Generators
Generators in Kamloops have fuel for 96 hours and those in Halifax for 80 hours. They are tested on the first Monday of each month, under load for 45 minutes. A failed test is repeated within two days. The fuel supplier has a contract to deliver within {{fuelHours}} hours, including in winter.

## 3.3 Planned maintenance
Maintenance that can affect customers takes place on Sundays between 1:00 AM and 5:00 AM local time. Customers receive notice at least {{maintNotice}} days ahead. Work that is not finished by 4:00 AM is rolled back.

## 3.4 Spare parts
Each site keeps enough spare disks, power supplies and network cards for 30 days. Stock is counted every two weeks. A part with a delivery time longer than eight weeks is kept at both sites.

# 4. Network operations

## 4.1 Monitoring
The network operations team watches the network at all hours. An alarm on a main fibre route is checked within two minutes. Repeated false alarms are fixed within a week, because people stop trusting an alarm that is often wrong.

## 4.2 Fibre cuts
Move traffic to the second route first and send a repair crew afterwards. Crews reach any cut in a city within {{crewCity}} hours and elsewhere within {{crewRural}} hours. The status page shows the affected area, not the exact location of the cut.

## 4.3 Emergency calls
Home phone service must be able to reach 9-1-1 during a power cut for as long as the customer's battery lasts. If emergency calls fail in any area, the incident is always SEV1, even if few customers are affected.

## 4.4 Blocking and filtering
Traffic is blocked only to protect the network or when a court orders it. The Privacy Office and Legal approve each request. Support agents do not discuss blocking requests with customers; they pass the question to Legal.

# 5. Customer support

## 5.1 Checking who is calling
Agents check two facts before they discuss an account: the account number and the answer to the security question. A date of birth alone is not enough. An agent who has doubts calls back on the number in the account.

## 5.2 Response targets

| Customer type | First answer | Target to solve |
|---|---|---|
| Home internet | {{homeAnswer}} minutes by phone | 48 hours |
| Business Fibre | 10 minutes by phone | 8 hours |
| Cloud, standard | 4 hours by ticket | 3 working days |
| Cloud, premium | 15 minutes by ticket | 6 hours |

## 5.3 Credits
A Business Fibre customer receives a credit of 5 percent of the monthly price for each full hour of an outage, up to 50 percent. Home customers receive one day of service for an outage longer than 24 hours. Agents may offer a goodwill credit of up to ${{goodwill}} without approval.

## 5.4 Cancelling
A customer can cancel by phone, chat or in the portal. Agents may make one offer to stay and then complete the request. Service ends 30 days after the request or on a later date chosen by the customer. Equipment is returned within 21 days.

## 5.5 Difficult calls
An agent may end a call after one clear warning if a customer uses threats or insults. The call is recorded in the account. A threat of violence is reported to the security desk at once.

# 6. Privacy requests and breaches

## 6.1 Access requests
When a customer asks to see their personal information, the Privacy Office replies within 21 days. This internal target is shorter than the legal limit. Requests are tracked in the Juniper Desk tool. An agent who receives a request forwards it the same day and does not try to answer it.

## 6.2 Checking the request
The Privacy Office confirms who is asking before anything is sent. Information about other people is removed. The reply is delivered through the customer portal and not by email. There is no charge for a first request in any 12 months.

## 6.3 Corrections and deletion
A correction is made within {{correctionDays}} days, and other organizations that received the wrong information are told. Information that is no longer needed is deleted. Some records are kept because tax or telecommunications rules require it, and the customer is told which ones.

## 6.4 Suspected breaches
Any employee who suspects a privacy breach tells the Privacy Office within 4 hours, on any day. Do not wait to be sure. Examples are an email with the wrong attachment, a stolen laptop or a customer who can see another customer's bill.

## 6.5 Deciding what to report
The Privacy Office decides whether there is a real risk of significant harm. It looks at how sensitive the information is and how likely it is to be misused. If there is a real risk, the Privacy Commissioner and the affected people are told as soon as feasible, as PIPEDA requires.

## 6.6 Breach records
The Privacy Office keeps a record of every breach for 36 months, including breaches that are not reported. The record describes what happened, what information was involved, what was decided and why. Records are reviewed every quarter to find patterns.

# 7. Recovery

## 7.1 Recovery targets
Times are counted from the start of the disruption:

| Service | Must be restored within | May lose data for at most |
|---|---|---|
| Customer connectivity | 1 hour | Not applicable |
| Cloud control system | 3 hours | 5 minutes |
| Customer portal | 6 hours | 15 minutes |
| Billing | 18 hours | 1 hour |
| Internal tools | 24 hours | 4 hours |

## 7.2 Backup site
Halifax and Kamloops back each other up. If one site fails, the other takes over connectivity automatically. Cloud customers move when the incident commander decides. Each site keeps {{spareCapacity}} percent of its capacity free for this purpose.

## 7.3 Backups
Customer portal data is copied to the other site every 15 minutes. A full backup is made each night and kept for 35 days. A backup that has never been restored is not trusted, so one backup from each system is restored every month.

## 7.4 Exercises
A full move from one site to the other is practised every September. Smaller exercises take place every quarter. The results are shared with all employees, including what went badly.

# 8. Safety

## 8.1 Lifting and electricity
Equipment heavier than 23 kilograms is lifted by two people or with the server lift. Only qualified electricians open electrical panels. Watches and rings are removed before work inside a rack.

## 8.2 Fire
The gas fire system gives a warning for 30 seconds before it starts. Leave at once. Do not go back for tools or laptops. The site manager confirms by radio that everyone is outside.

## 8.3 Working alone
Nobody works alone in a server room at night. A technician who is alone at a remote site checks in by phone every hour. If a check-in is missed by 15 minutes, network operations sends help.

# Appendix A. Monthly checklist for site managers

- Approve the site access list.
- Review the generator test and the fuel level.
- Restore one backup from each system and record the time it took.
- Check that spare parts match the stock record.
- Close or reschedule overdue maintenance.
- Send the site report to the director by the fifth working day.

# Appendix B. Tools

| Tool | Used for | Owner |
|---|---|---|
| Juniper Desk | Privacy requests and breach records | Privacy Office |
| Waypoint board | Incident actions | Site Reliability |
| Tallybird | Expenses and benefits claims | Finance |
| Status page | Public service updates | Network operations |

# Appendix C. Contacts

| Team | Extension |
|---|---|
| Network operations | 4460 |
| Privacy Office | 4417 |
| Halifax site manager | 4301 |
| Kamloops site manager | 4302 |
