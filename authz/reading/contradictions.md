# Rule precedence

[Reading index](../LAWS-READING.md)

Later INTENT rules win. Rule 47 replaces rule 32's absolute ceiling limit.
An agent's own grant can extend its ceiling; owner rights and the editor
cap still bound it. Rule 56 extends manager-only grants with admin
authority. Rule 109 limits that authority to spaces, and rule 108 adds
revoke. An admin can grant itself a space role, then use it on children.

Rule 105 replaces rule 23 and amends rules 27 and 65. Active person admins
read every live resource, so nothing live is hidden from them under rule
40. They receive no other content right from admin status. Rule 106 keeps
their agents at the owner's rank without rule 105.

Rule 62 gives local group rename/delete only to admins. Rule 63 accepts
repeated restriction commands without changing authorization tuples or
adding another implicit manager grant. Accepted events still enter the
append-only log. Rule 64 permits agent space creation/group changes only
with an instance-wide ceiling that reaches editor after the editor cap,
and with the owner's authority. Scoped or lower ceilings are forbidden,
even when own grants otherwise supply editor on content.

Rule 57 removes caller-chosen ids from resource/link creation commands.
Rules 50 and 58 fix expiry at the strict deadline and require a time step.
Rule 66 narrows move authority when any reader gains access. Rule 67 fixes
restoration to the role before restrict and treats a same-role grant as a
change. Rule 68 permits signed-in space readers to see manager metadata,
which is the explicit exception to general grant-list privacy in rule 59.
Anonymous still receives no managers. Rule 69 replaces the earlier
link-only agent branch; a link adds viewer to normal agent rights.
Rules 70-74 fix disable provenance, manager space deletion, audit readers,
deleted-user cleanup, and group metadata privacy.

Rule 75 replaces unconditional session closure with fallback to the current
independent role. Rule 76 adds publication viewer outside agent ceilings.
Rule 77 extends server id allocation to agents and hides foreign agent
command targets. Rule 78 judges move gains by users/anonymous, excluding
agent-only gains, and returns ordinary Forbidden without reader details.

Rule 79 limits agent privacy to commands and recipient validation. Agent
ids remain in grant lists and space audits visible under their own reader
policies. Rule 81 permits managers to revoke existing foreign-agent grants
despite recipient privacy. Rule 82 adds the trusted SignIn actor. Rule 83
refines invitation application to current inviter authority and audited drops.

Rule 85 supersedes rules 80 and 84. It replaces per-space group exposure
routing with one instance-wide admin membership log. Entries name admins
and groups, for changes by any actor. All space managers and instance admins
can read it. Promotion snapshots also disclose groups held before promotion.
Q42-Q44 are void. Rule 86 answers Q45: each promotion has exactly one entry
with a possibly empty group list, whether the user is active or disabled.
Rule 87 answers Q46. It retains the actor, including Sync, as an explicit
exception to rule 74 for the sync status revealed in the log. Entries never
list other members, so they retain no original command.
Rule 88 answers Q47 with a destination-only moved-subtree entry listing
admin grants. The review's suggestion to log both spaces does not apply.
Rule 89 answers Q49 by including manager-only groups with member False.
Rule 90 answers Q48: synced-group insertion requires Entra user provenance
or another synced group. Local accounts remain ineligible despite an email
match. All listed Questions have operator answers or are void. The model
remains a draft until freeze.
