import Base

# Candidate only. Strings are canonical identity data; see LAWS-READING.md.
type Binding is Data:
  Binding{account: String, user: String, provider: Provider, object: String, tenant: Maybe<&2, String>, email: String, revision: String}
type Provider is Data:
  Password{}
  Microsoft{}
  Other{}
type Attribute is Data:
  Mail{}
  Upn{}
type Evidence is Data:
  Pinned{invite: String, inviter: String}
  Graph{object: String, tenant: String, attribute: Attribute, value: String, domain: String}
type Proof is Data:
  Proof{account: String, user: String, email: String, revision: String, checked: Nat, evidence: Evidence}
type Input is Data:
  Input{binding: Binding, proof: Maybe<&2, Proof>, allowed: List<&2, String>, now: Nat, microsoft: Bool}
type GraphUser is Data:
  GraphUser{object: String, mail: Maybe<&2, String>, upn: Maybe<&2, String>}
type Domain is Data:
  Domain{name: String, verified: Bool}
type Match is Data:
  Match{attribute: Attribute, value: String, domain: String}
type Invite is Data:
  Invite{inviter: String, email: String, accepted: Bool}

# Canonical email domain, rejecting absent/repeated @ and an empty local part.
def prepend_domain(c: Char, tail: String) -> String:
  match tail:
    case SNil{}: ""
    case SCon{h, t}: SCon{c, SCon{h, t}}

def domain_tail(+s: String) -> String:
  match s:
    case SNil{}: ""
    case SCon{c, rest}:
      Bool.pick(String, Char.is_eq(c, '@'), "", Bool.pick(String, String.is_empty(rest), SCon{c, SNil{}}, prepend_domain(c, domain_tail(rest))))

def domain_seek(+s: String) -> String:
  match s:
    case SNil{}: ""
    case SCon{c, rest}:
      Bool.pick(Unit -> String, Char.is_eq(c, '@'), u => domain_tail(rest), u => domain_seek(rest))(Unit{})

def email_domain(+s: String) -> String:
  match s:
    case SNil{}: ""
    case SCon{c, rest}:
      Bool.pick(String, Char.is_eq(c, '@'), "", domain_seek(rest))

def contains(+tenant: String, allowed: List<&2, String>) -> Bool:
  match allowed:
    case Nil{}: False{}
    case Con{head, rest}: String.eq(tenant, head) || contains(tenant, rest)

def allowed_tenant(+stored: Maybe<&2, String>, +claimed: String, allowed: List<&2, String>) -> Bool:
  match stored:
    case None{}: False{}
    case Some{tenant}: String.eq(tenant, claimed) && contains(tenant, allowed)

def fresh(+observed: Nat, +now: Nat) -> Bool:
  Nat.is_le(observed, now) && Nat.is_le(Nat.sub(now, observed), 86400000n)

def source_trust(evidence: Evidence, +provider: Provider, +object: String, +tenant: Maybe<&2, String>, +email: String, +allowed: List<&2, String>, +checked: Nat, +now: Nat, +microsoft: Bool) -> Bool:
  match evidence:
    case Pinned{invite, inviter}:
      match provider:
        case Password{}: Bool.not(microsoft) && Bool.not(String.is_empty(invite)) && Bool.not(String.is_empty(inviter))
        case _: False{}
    case Graph{po, pt, attribute, value, domain}:
      match provider:
        case Microsoft{}: allowed_tenant(tenant, pt, allowed) && String.eq(object, po) && String.eq(email, value) && Bool.not(String.is_empty(email_domain(email))) && String.eq(email_domain(email), domain) && fresh(checked, now)
        case _: False{}

def email_trust(+input: Input) -> Bool:
  Input{Binding{account, user, provider, object, tenant, email, revision}, proof, allowed, now, microsoft} = input
  match proof:
    case None{}: False{}
    case Some{Proof{pa, pu, pe, pr, checked, evidence}}:
      String.eq(account, pa) && String.eq(user, pu) && String.eq(email, pe) && String.eq(revision, pr) && source_trust(evidence, provider, object, tenant, email, allowed, checked, now, microsoft)

def verified_domain(+name: String, domains: List<&2, Domain>) -> Bool:
  match domains:
    case Nil{}: False{}
    case Con{Domain{domain, verified}, rest}: (verified && String.eq(name, domain)) || verified_domain(name, rest)

def value_matches(+email: String, value: Maybe<&2, String>) -> Bool:
  match value:
    case None{}: False{}
    case Some{v}: String.eq(email, v)

def graph_match(+binding: Binding, +user: Maybe<&2, GraphUser>, domains: List<&2, Domain>) -> Maybe<&2, Match>:
  Binding{account, uid, provider, object, tenant, email, revision} = binding
  match user:
    case None{}: None{}
    case Some{GraphUser{id, mail, upn}}:
      +domain = email_domain(email)
      Bool.pick(Maybe<&2, Match>, String.eq(object, id) && Bool.not(String.is_empty(domain)) && verified_domain(domain, domains),
        Bool.pick(Maybe<&2, Match>, value_matches(email, mail), Some{Match{Mail{}, email, domain}},
          Bool.pick(Maybe<&2, Match>, value_matches(email, upn), Some{Match{Upn{}, email, domain}}, None{})), None{})

def may_publish(+captured_revision: String, +current_revision: String, +captured_generation: String, +current_generation: String) -> Bool:
  String.eq(captured_revision, current_revision) && String.eq(captured_generation, current_generation)

def backfill_records(+event_inviter: Maybe<&2, String>, +invite: Maybe<&2, Invite>, +email: String) -> Bool:
  match event_inviter invite:
    case Some{event} Some{Invite{inviter, pinned, accepted}}:
      accepted && Bool.not(String.is_empty(pinned)) && String.eq(event, inviter) && String.eq(email, pinned)
    case _ _: False{}

def pinned_backfill(password: Bool, admitted: Bool, system: Bool, event_inviter: Maybe<&2, String>, invite: Maybe<&2, Invite>, email: String) -> Bool:
  password && admitted && Bool.not(system) && backfill_records(event_inviter, invite, email)
