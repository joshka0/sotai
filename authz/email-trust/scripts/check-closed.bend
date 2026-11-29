import Base
import ../Kernel.bend as K

# Candidate evaluation, not a proof and not the native differential gate.
def binding() -> K.Binding:
  K.Binding{"a", "u", K.Microsoft{}, "o", Some{"t"}, "alex@example.com", "r"}

def graph(+observed: Nat, +tenant: String, +attribute: K.Attribute) -> K.Proof:
  K.Proof{"a", "u", "alex@example.com", "r", observed, K.Graph{"o", tenant, attribute, "alex@example.com", "example.com"}}

def trust(+observed: Nat, +now: Nat, +tenant: String, +attribute: K.Attribute) -> Bool:
  K.email_trust(K.Input{binding(), Some{graph(observed, tenant, attribute)}, ["t", "other"], now, False{}})

def pinned(+observed: Nat, +now: Nat, +ms: Bool, +invite: String) -> Bool:
  K.email_trust(K.Input{K.Binding{"a", "u", K.Password{}, "", None{}, "alex@example.com", "r"}, Some{K.Proof{"a", "u", "alex@example.com", "r", observed, K.Pinned{invite, "inviter"}}}, [], now, ms})

def matched_mail(result: Maybe<&2, K.Match>) -> Bool:
  match result:
    case Some{K.Match{K.Mail{}, value, domain}}: String.eq(value, "alex@example.com") && String.eq(domain, "example.com")
    case _: False{}

def matched_upn(result: Maybe<&2, K.Match>) -> Bool:
  match result:
    case Some{K.Match{K.Upn{}, value, domain}}: String.eq(value, "alex@example.com") && String.eq(domain, "example.com")
    case _: False{}

def no_match(result: Maybe<&2, K.Match>) -> Bool:
  match result:
    case None{}: True{}
    case _: False{}

def case_missing_stored_tenant() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Microsoft{}, "o", None{}, "alex@example.com", "r"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_tenant_not_allowed() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Microsoft{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{graph(0n, "t", K.Mail{})}, ["other"], 0n, False{}}))

def case_password_graph() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Password{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_microsoft_pinned() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Microsoft{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{K.Proof{"a", "u", "alex@example.com", "r", 0n, K.Pinned{"invite", "inviter"}}}, ["t"], 0n, False{}}))

def case_other_graph() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Other{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_other_pinned() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Other{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{K.Proof{"a", "u", "alex@example.com", "r", 0n, K.Pinned{"invite", "inviter"}}}, ["t"], 0n, False{}}))

def case_account_mismatch() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"different", "u", K.Microsoft{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_user_mismatch() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "different", K.Microsoft{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_email_mismatch() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Microsoft{}, "o", Some{"t"}, "different", "r"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_revision_mismatch() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Microsoft{}, "o", Some{"t"}, "alex@example.com", "different"}, Some{graph(0n, "t", K.Mail{})}, ["t"], 0n, False{}}))

def case_empty_inviter() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Password{}, "o", Some{"t"}, "alex@example.com", "r"}, Some{K.Proof{"a", "u", "alex@example.com", "r", 0n, K.Pinned{"invite", ""}}}, ["t"], 0n, False{}}))

def case_trailing_at_domain() -> Bool:
  String.eq(K.email_domain("alex@"), "")

def case_empty_domain_graph_proof() -> Bool:
  Bool.not(K.email_trust(K.Input{K.Binding{"a", "u", K.Microsoft{}, "o", Some{"t"}, "alex@", "r"}, Some{K.Proof{"a", "u", "alex@", "r", 0n, K.Graph{"o", "t", K.Mail{}, "alex@", ""}}}, ["t"], 0n, False{}}))

def case_backfill_not_password() -> Bool:
  Bool.not(K.pinned_backfill(False{}, True{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com"))

def case_backfill_not_admitted() -> Bool:
  Bool.not(K.pinned_backfill(True{}, False{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com"))

def case_backfill_system() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, True{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com"))

def case_backfill_missing_event() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, None{}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com"))

def case_backfill_missing_invite() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, None{}, "alex@example.com"))

def case_backfill_unaccepted() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", False{}}}, "alex@example.com"))

def case_backfill_unpinned() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "", True{}}}, ""))

def case_backfill_wrong_inviter() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, Some{"other"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com"))

def case_backfill_wrong_email() -> Bool:
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "other@example.com"))

def case_graph_mail() -> Bool:
  matched_mail(K.graph_match(binding(), Some{K.GraphUser{"o", Some{"alex@example.com"}, None{}}}, [K.Domain{"example.com", True{}}]))

def case_graph_upn() -> Bool:
  matched_upn(K.graph_match(binding(), Some{K.GraphUser{"o", None{}, Some{"alex@example.com"}}}, [K.Domain{"example.com", True{}}]))

def case_graph_mail_first_tie() -> Bool:
  matched_mail(K.graph_match(binding(), Some{K.GraphUser{"o", Some{"alex@example.com"}, Some{"alex@example.com"}}}, [K.Domain{"example.com", True{}}]))

def case_graph_missing_user() -> Bool:
  no_match(K.graph_match(binding(), None{}, [K.Domain{"example.com", True{}}]))

def original_cases() -> Bool:
  trust(0n, 86400000n, "t", K.Mail{}) &&
  trust(0n, 86400000n, "t", K.Upn{}) &&
  Bool.not(trust(0n, 86400001n, "t", K.Mail{})) &&
  Bool.not(trust(1n, 0n, "t", K.Mail{})) &&
  Bool.not(trust(0n, 0n, "other", K.Mail{})) &&
  Bool.not(K.email_trust(K.Input{binding(), None{}, ["t"], 0n, False{}})) &&
  pinned(0n, 86400001n, False{}, "invite") &&
  pinned(1n, 0n, False{}, "invite") &&
  Bool.not(pinned(0n, 0n, True{}, "invite")) &&
  Bool.not(pinned(0n, 0n, False{}, "")) &&
  K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com") &&
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, None{}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com")) &&
  Bool.not(K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, None{}, "alex@example.com")) &&
  K.may_publish("r", "r", "g", "g") &&
  Bool.not(K.may_publish("r", "r", "old", "new")) &&
  Bool.not(K.may_publish("old", "new", "g", "g")) &&
  String.eq(K.email_domain("alex@example.com"), "example.com") &&
  String.eq(K.email_domain("alex@sub.example.com"), "sub.example.com") &&
  String.eq(K.email_domain("alex@@example.com"), "") &&
  String.eq(K.email_domain("@example.com"), "") &&
  Bool.not(K.verified_domain("example.com", [K.Domain{"sub.example.com", True{}}, K.Domain{"com", True{}}, K.Domain{"example.com", False{}}])) &&
  K.value_matches("alex@example.com", Some{"alex@example.com"}) &&
  Bool.not(K.value_matches("alex@example.com", Some{"alias@example.com"}))

def main() -> Bool:
  original_cases() &&
  case_missing_stored_tenant() &&
  case_tenant_not_allowed() &&
  case_password_graph() &&
  case_microsoft_pinned() &&
  case_other_graph() &&
  case_other_pinned() &&
  case_account_mismatch() &&
  case_user_mismatch() &&
  case_email_mismatch() &&
  case_revision_mismatch() &&
  case_empty_inviter() &&
  case_trailing_at_domain() &&
  case_empty_domain_graph_proof() &&
  case_backfill_not_password() &&
  case_backfill_not_admitted() &&
  case_backfill_system() &&
  case_backfill_missing_event() &&
  case_backfill_missing_invite() &&
  case_backfill_unaccepted() &&
  case_backfill_unpinned() &&
  case_backfill_wrong_inviter() &&
  case_backfill_wrong_email() &&
  case_graph_mail() &&
  case_graph_upn() &&
  case_graph_mail_first_tie() &&
  case_graph_missing_user()
