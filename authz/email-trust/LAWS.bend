import Base
import ./Kernel.bend as K

# Candidate claims from ADR 0036 D5/D6. Intentionally open; no proofs.
def binding(+provider: K.Provider, +tenant: Maybe<&2, String>) -> K.Binding:
  K.Binding{"account", "user", provider, "object", tenant, "alex@example.com", "revision"}

def graph(+attribute: K.Attribute, +tenant: String, +observed: Nat) -> K.Proof:
  K.Proof{"account", "user", "alex@example.com", "revision", observed, K.Graph{"object", tenant, attribute, "alex@example.com", "example.com"}}

def pinned(+invite: String, +inviter: String, +observed: Nat) -> K.Proof:
  K.Proof{"account", "user", "alex@example.com", "revision", observed, K.Pinned{invite, inviter}}

def identity_matches(+b: K.Binding, +p: K.Proof) -> Bool:
  K.Binding{account, user, provider, object, tenant, email, revision} = b
  K.Proof{pa, pu, pe, pr, checked, evidence} = p
  String.eq(account, pa) && String.eq(user, pu) && String.eq(email, pe) && String.eq(revision, pr)

law missing_proof_is_masked:
  for +b: K.Binding
  for +allowed: List<&2, String>
  for +now: Nat
  for +ms: Bool
  {K.email_trust(K.Input{b, None{}, allowed, now, ms}) == False{} : Bool}

law identity_mismatch_is_masked:
  for +b: K.Binding
  for +p: K.Proof
  for +allowed: List<&2, String>
  for +now: Nat
  for +ms: Bool
  for mismatch: {identity_matches(b, p) == False{} : Bool}
  {K.email_trust(K.Input{b, Some{p}, allowed, now, ms}) == False{} : Bool}

law graph_requires_microsoft:
  for +attribute: K.Attribute
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Password{}, Some{"tenant"}), Some{graph(attribute, "tenant", observed)}, ["tenant"], now, False{}}) == False{} : Bool}

law graph_requires_stored_tenant:
  for +attribute: K.Attribute
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Microsoft{}, None{}), Some{graph(attribute, "tenant", observed)}, ["tenant"], now, False{}}) == False{} : Bool}

law graph_requires_allowed_tenant:
  for +attribute: K.Attribute
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{graph(attribute, "tenant", observed)}, [], now, False{}}) == False{} : Bool}

law graph_rejects_other_tenant:
  for +attribute: K.Attribute
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{graph(attribute, "other", observed)}, ["tenant", "other"], now, False{}}) == False{} : Bool}

law graph_accepts_exactly_24_hours:
  for +attribute: K.Attribute
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{graph(attribute, "tenant", 0n)}, ["tenant"], 86400000n, False{}}) == True{} : Bool}

law graph_rejects_24_hours_plus_one_ms:
  for +attribute: K.Attribute
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{graph(attribute, "tenant", 0n)}, ["tenant"], 86400001n, False{}}) == False{} : Bool}

law graph_rejects_future_proof:
  for +attribute: K.Attribute
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{graph(attribute, "tenant", 1n)}, ["tenant"], 0n, False{}}) == False{} : Bool}

law graph_positive_progress:
  for +attribute: K.Attribute
  for +observed: Nat
  for +now: Nat
  for not_future: {Nat.is_le(observed, now) == True{} : Bool}
  for within_day: {Nat.is_le(Nat.sub(now, observed), 86400000n) == True{} : Bool}
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{graph(attribute, "tenant", observed)}, ["tenant"], now, False{}}) == True{} : Bool}

law graph_rejects_wrong_object:
  for +object: String
  for +value: String
  for +domain: String
  for mismatch: {Bool.not(String.eq(object, "object")) == True{} : Bool}
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{K.Proof{"account", "user", "alex@example.com", "revision", 0n, K.Graph{object, "tenant", K.Mail{}, value, domain}}}, ["tenant"], 0n, False{}}) == False{} : Bool}

law graph_rejects_wrong_value:
  for +object: String
  for +value: String
  for +domain: String
  for mismatch: {Bool.not(String.eq(value, "alex@example.com")) == True{} : Bool}
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{K.Proof{"account", "user", "alex@example.com", "revision", 0n, K.Graph{object, "tenant", K.Mail{}, value, domain}}}, ["tenant"], 0n, False{}}) == False{} : Bool}

law graph_rejects_wrong_domain:
  for +object: String
  for +value: String
  for +domain: String
  for mismatch: {Bool.not(String.eq(domain, "example.com")) == True{} : Bool}
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{K.Proof{"account", "user", "alex@example.com", "revision", 0n, K.Graph{object, "tenant", K.Mail{}, value, domain}}}, ["tenant"], 0n, False{}}) == False{} : Bool}

law pinned_positive_without_expiry:
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Password{}, None{}), Some{pinned("invite", "inviter", observed)}, [], now, False{}}) == True{} : Bool}

law pinned_cannot_bypass_microsoft_binding:
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Password{}, None{}), Some{pinned("invite", "inviter", observed)}, [], now, True{}}) == False{} : Bool}

law pinned_requires_password_provider:
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Microsoft{}, Some{"tenant"}), Some{pinned("invite", "inviter", observed)}, ["tenant"], now, False{}}) == False{} : Bool}

law pinned_requires_invite_id:
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Password{}, None{}), Some{pinned("", "inviter", observed)}, [], now, False{}}) == False{} : Bool}

law pinned_requires_inviter_id:
  for +observed: Nat
  for +now: Nat
  {K.email_trust(K.Input{binding(K.Password{}, None{}), Some{pinned("invite", "", observed)}, [], now, False{}}) == False{} : Bool}

# The ADR's success conditions, independently stated for arbitrary records.
def attribute_matches(attribute: K.Attribute, +email: String, +mail: Maybe<&2, String>, +upn: Maybe<&2, String>) -> Bool:
  match attribute:
    case K.Mail{}: K.value_matches(email, mail)
    case K.Upn{}: K.value_matches(email, upn) && Bool.not(K.value_matches(email, mail))

def graph_match_requirements(+binding: K.Binding, +user: Maybe<&2, K.GraphUser>, +domains: List<&2, K.Domain>, +attribute: K.Attribute, +value: String, +domain: String) -> Bool:
  K.Binding{account, uid, provider, object, tenant, email, revision} = binding
  match user:
    case None{}: False{}
    case Some{K.GraphUser{id, mail, upn}}:
      String.eq(object, id) && String.eq(domain, K.email_domain(email)) && Bool.not(String.is_empty(domain)) && K.verified_domain(domain, domains) && String.eq(value, email) && attribute_matches(attribute, email, mail, upn)

law graph_match_soundness:
  for +binding: K.Binding
  for +user: Maybe<&2, K.GraphUser>
  for +domains: List<&2, K.Domain>
  for +attribute: K.Attribute
  for +value: String
  for +domain: String
  for matched: {K.graph_match(binding, user, domains) == Some{K.Match{attribute, value, domain}} : Maybe<&2, K.Match>}
  {graph_match_requirements(binding, user, domains, attribute, value, domain) == True{} : Bool}

law graph_match_progress:
  for +binding: K.Binding
  for +user: Maybe<&2, K.GraphUser>
  for +domains: List<&2, K.Domain>
  for +attribute: K.Attribute
  for +value: String
  for +domain: String
  for eligible: {graph_match_requirements(binding, user, domains, attribute, value, domain) == True{} : Bool}
  {K.graph_match(binding, user, domains) == Some{K.Match{attribute, value, domain}} : Maybe<&2, K.Match>}

law graph_match_missing_user:
  for +binding: K.Binding
  for +domains: List<&2, K.Domain>
  {K.graph_match(binding, None{}, domains) == None{} : Maybe<&2, K.Match>}

law publication_requires_both_fences:
  for +cr: String
  for +r: String
  for +cg: String
  for +g: String
  for superseded: {Bool.not(String.eq(cr, r)) || Bool.not(String.eq(cg, g)) == True{} : Bool}
  {K.may_publish(cr, r, cg, g) == False{} : Bool}

law publication_positive_progress:
  for +revision: String
  for +generation: String
  {K.may_publish(revision, revision, generation, generation) == True{} : Bool}

law backfill_positive_progress:
  {K.pinned_backfill(True{}, True{}, False{}, Some{"inviter"}, Some{K.Invite{"inviter", "alex@example.com", True{}}}, "alex@example.com") == True{} : Bool}

law backfill_requires_both_records:
  for +password: Bool
  for +admitted: Bool
  for +system: Bool
  for +email: String
  for +invite: Maybe<&2, K.Invite>
  for +event: Maybe<&2, String>
  {K.pinned_backfill(password, admitted, system, None{}, invite, email) || K.pinned_backfill(password, admitted, system, event, None{}, email) == False{} : Bool}

law backfill_requires_current_eligible_account:
  for +password: Bool
  for +admitted: Bool
  for +system: Bool
  for +event: Maybe<&2, String>
  for +invite: Maybe<&2, K.Invite>
  for +email: String
  for ineligible: {Bool.not(password) || Bool.not(admitted) || system == True{} : Bool}
  {K.pinned_backfill(password, admitted, system, event, invite, email) == False{} : Bool}

law backfill_rejects_unaccepted_or_unpinned_or_mismatched:
  for +inviter: String
  for +event: String
  for +pinned_email: String
  for +email: String
  for +accepted: Bool
  for invalid: {Bool.not(accepted) || String.is_empty(pinned_email) || Bool.not(String.eq(inviter, event)) || Bool.not(String.eq(pinned_email, email)) == True{} : Bool}
  {K.pinned_backfill(True{}, True{}, False{}, Some{event}, Some{K.Invite{inviter, pinned_email, accepted}}, email) == False{} : Bool}

def password(provider: K.Provider) -> Bool:
  match provider:
    case K.Password{}: True{}
    case _: False{}

def microsoft(provider: K.Provider) -> Bool:
  match provider:
    case K.Microsoft{}: True{}
    case _: False{}

law any_pinned_success_requires_provenance:
  for +account: String
  for +user: String
  for +provider: K.Provider
  for +object: String
  for +tenant: Maybe<&2, String>
  for +email: String
  for +revision: String
  for +allowed: List<&2, String>
  for +observed: Nat
  for +now: Nat
  for +ms: Bool
  for +invite: String
  for +inviter: String
  for accepted: {K.email_trust(K.Input{K.Binding{account, user, provider, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Pinned{invite, inviter}}}, allowed, now, ms}) == True{} : Bool}
  {password(provider) && Bool.not(ms) && Bool.not(String.is_empty(invite)) && Bool.not(String.is_empty(inviter)) == True{} : Bool}

law any_eligible_pinned_account_progresses:
  for +account: String
  for +user: String
  for +provider: K.Provider
  for +object: String
  for +tenant: Maybe<&2, String>
  for +email: String
  for +revision: String
  for +allowed: List<&2, String>
  for +observed: Nat
  for +now: Nat
  for +ms: Bool
  for +invite: String
  for +inviter: String
  for eligible: {password(provider) && Bool.not(ms) && Bool.not(String.is_empty(invite)) && Bool.not(String.is_empty(inviter)) == True{} : Bool}
  {K.email_trust(K.Input{K.Binding{account, user, provider, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Pinned{invite, inviter}}}, allowed, now, ms}) == True{} : Bool}

law any_graph_success_requires_current_evidence:
  for +account: String
  for +user: String
  for +provider: K.Provider
  for +object: String
  for +tenant: Maybe<&2, String>
  for +email: String
  for +revision: String
  for +allowed: List<&2, String>
  for +observed: Nat
  for +now: Nat
  for +ms: Bool
  for +po: String
  for +pt: String
  for +attribute: K.Attribute
  for +value: String
  for +domain: String
  for accepted: {K.email_trust(K.Input{K.Binding{account, user, provider, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Graph{po, pt, attribute, value, domain}}}, allowed, now, ms}) == True{} : Bool}
  {microsoft(provider) && K.allowed_tenant(tenant, pt, allowed) && String.eq(object, po) && String.eq(email, value) && Bool.not(String.is_empty(K.email_domain(email))) && String.eq(K.email_domain(email), domain) && Nat.is_le(observed, now) && Nat.is_le(Nat.sub(now, observed), 86400000n) == True{} : Bool}

law any_eligible_graph_account_progresses:
  for +account: String
  for +user: String
  for +provider: K.Provider
  for +object: String
  for +tenant: Maybe<&2, String>
  for +email: String
  for +revision: String
  for +allowed: List<&2, String>
  for +observed: Nat
  for +now: Nat
  for +ms: Bool
  for +po: String
  for +pt: String
  for +attribute: K.Attribute
  for +value: String
  for +domain: String
  for eligible: {microsoft(provider) && K.allowed_tenant(tenant, pt, allowed) && String.eq(object, po) && String.eq(email, value) && Bool.not(String.is_empty(K.email_domain(email))) && String.eq(K.email_domain(email), domain) && Nat.is_le(observed, now) && Nat.is_le(Nat.sub(now, observed), 86400000n) == True{} : Bool}
  {K.email_trust(K.Input{K.Binding{account, user, provider, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Graph{po, pt, attribute, value, domain}}}, allowed, now, ms}) == True{} : Bool}

law graph_rejects_empty_email_domain:
  for +account: String
  for +user: String
  for +provider: K.Provider
  for +object: String
  for +tenant: Maybe<&2, String>
  for +email: String
  for +revision: String
  for +allowed: List<&2, String>
  for +observed: Nat
  for +now: Nat
  for +ms: Bool
  for +po: String
  for +pt: String
  for +attribute: K.Attribute
  for +value: String
  for +domain: String
  for empty: {String.is_empty(K.email_domain(email)) == True{} : Bool}
  {K.email_trust(K.Input{K.Binding{account, user, provider, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Graph{po, pt, attribute, value, domain}}}, allowed, now, ms}) == False{} : Bool}

law any_eligible_backfill_progresses:
  for +password: Bool
  for +admitted: Bool
  for +system: Bool
  for +event: String
  for +inviter: String
  for +pinned_email: String
  for +email: String
  for +accepted: Bool
  for eligible: {password && admitted && Bool.not(system) && accepted && Bool.not(String.is_empty(pinned_email)) && String.eq(event, inviter) && String.eq(pinned_email, email) == True{} : Bool}
  {K.pinned_backfill(password, admitted, system, Some{event}, Some{K.Invite{inviter, pinned_email, accepted}}, email) == True{} : Bool}
