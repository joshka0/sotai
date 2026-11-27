import Base
import ./Kernel.bend as K
import ./LAWS.bend as Laws
import ./proof/lib.bend as L

# Proofs of the 33 frozen email-trust laws. Generic Boolean and string
# lemmas live in proof/lib.bend; Graph-match helpers follow here.

# Graph matching, with its three decisions abstracted.
def pick3(c: Bool, m1: Bool, m2: Bool, +e: String, +d: String) -> Maybe<&2, K.Match>:
  Bool.pick(Maybe<&2, K.Match>, c, Bool.pick(Maybe<&2, K.Match>, m1, Some{K.Match{K.Mail{}, e, d}}, Bool.pick(Maybe<&2, K.Match>, m2, Some{K.Match{K.Upn{}, e, d}}, None{})), None{})

def m_some(m: Maybe<&2, K.Match>) -> Bool:
  match m:
    case None{}:
      False{}
    case Some{x}:
      True{}

def m_mail(m: Maybe<&2, K.Match>) -> Bool:
  match m:
    case None{}:
      False{}
    case Some{K.Match{K.Mail{}, v, d}}:
      True{}
    case Some{K.Match{K.Upn{}, v, d}}:
      False{}

def m_value(m: Maybe<&2, K.Match>) -> String:
  match m:
    case None{}:
      ""
    case Some{K.Match{a, v, d}}:
      v

def m_domain(m: Maybe<&2, K.Match>) -> String:
  match m:
    case None{}:
      ""
    case Some{K.Match{a, v, d}}:
      d

def none_some(-G: Type, -at: K.Attribute, -v: String, -dm: String, h: {None{} == Some{K.Match{at, v, dm}} : Maybe<&2, K.Match>}) -> G:
  L.absurd_ft(G, Equal.cong(Maybe<&2, K.Match>, Bool, x => m_some(x), None{}, Some{K.Match{at, v, dm}}, h))

def ms_c(c: Bool, -m1: Bool, -m2: Bool, -e: String, -d: String, -at: K.Attribute, -v: String, -dm: String, h: {pick3(c, m1, m2, e, d) == Some{K.Match{at, v, dm}} : Maybe<&2, K.Match>}) -> {c == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      none_some({False{} == True{} : Bool}, at, v, dm, h)

def ms_v(c: Bool, m1: Bool, m2: Bool, +e: String, +d: String, -at: K.Attribute, -v: String, -dm: String, h: {pick3(c, m1, m2, e, d) == Some{K.Match{at, v, dm}} : Maybe<&2, K.Match>}) -> {e == v : String}:
  match c m1 m2:
    case False{} _ _:
      none_some({e == v : String}, at, v, dm, h)
    case True{} True{} _:
      Equal.cong(Maybe<&2, K.Match>, String, x => m_value(x), Some{K.Match{K.Mail{}, e, d}}, Some{K.Match{at, v, dm}}, h)
    case True{} False{} True{}:
      Equal.cong(Maybe<&2, K.Match>, String, x => m_value(x), Some{K.Match{K.Upn{}, e, d}}, Some{K.Match{at, v, dm}}, h)
    case True{} False{} False{}:
      none_some({e == v : String}, at, v, dm, h)

def ms_d(c: Bool, m1: Bool, m2: Bool, +e: String, +d: String, -at: K.Attribute, -v: String, -dm: String, h: {pick3(c, m1, m2, e, d) == Some{K.Match{at, v, dm}} : Maybe<&2, K.Match>}) -> {d == dm : String}:
  match c m1 m2:
    case False{} _ _:
      none_some({d == dm : String}, at, v, dm, h)
    case True{} True{} _:
      Equal.cong(Maybe<&2, K.Match>, String, x => m_domain(x), Some{K.Match{K.Mail{}, e, d}}, Some{K.Match{at, v, dm}}, h)
    case True{} False{} True{}:
      Equal.cong(Maybe<&2, K.Match>, String, x => m_domain(x), Some{K.Match{K.Upn{}, e, d}}, Some{K.Match{at, v, dm}}, h)
    case True{} False{} False{}:
      none_some({d == dm : String}, at, v, dm, h)

def ms_mail(c: Bool, m1: Bool, m2: Bool, +e: String, +d: String, -v: String, -dm: String, h: {pick3(c, m1, m2, e, d) == Some{K.Match{K.Mail{}, v, dm}} : Maybe<&2, K.Match>}) -> {m1 == True{} : Bool}:
  match c m1 m2:
    case False{} _ _:
      none_some({m1 == True{} : Bool}, K.Mail{}, v, dm, h)
    case True{} True{} _:
      {==}
    case True{} False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, Equal.cong(Maybe<&2, K.Match>, Bool, x => m_mail(x), Some{K.Match{K.Upn{}, e, d}}, Some{K.Match{K.Mail{}, v, dm}}, h))
    case True{} False{} False{}:
      none_some({False{} == True{} : Bool}, K.Mail{}, v, dm, h)

def ms_upn1(c: Bool, m1: Bool, -m2: Bool, +e: String, +d: String, -v: String, -dm: String, h: {pick3(c, m1, m2, e, d) == Some{K.Match{K.Upn{}, v, dm}} : Maybe<&2, K.Match>}) -> {m1 == False{} : Bool}:
  match c m1:
    case False{} _:
      none_some({m1 == False{} : Bool}, K.Upn{}, v, dm, h)
    case True{} True{}:
      L.absurd_tf({True{} == False{} : Bool}, Equal.cong(Maybe<&2, K.Match>, Bool, x => m_mail(x), Some{K.Match{K.Mail{}, e, d}}, Some{K.Match{K.Upn{}, v, dm}}, h))
    case True{} False{}:
      {==}

def ms_upn2(c: Bool, m1: Bool, m2: Bool, +e: String, +d: String, -v: String, -dm: String, h: {pick3(c, m1, m2, e, d) == Some{K.Match{K.Upn{}, v, dm}} : Maybe<&2, K.Match>}) -> {m2 == True{} : Bool}:
  match c m1 m2:
    case False{} _ _:
      none_some({m2 == True{} : Bool}, K.Upn{}, v, dm, h)
    case True{} True{} _:
      L.absurd_tf({m2 == True{} : Bool}, Equal.cong(Maybe<&2, K.Match>, Bool, x => m_mail(x), Some{K.Match{K.Mail{}, e, d}}, Some{K.Match{K.Upn{}, v, dm}}, h))
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      none_some({False{} == True{} : Bool}, K.Upn{}, v, dm, h)

def prog_mail(c: Bool, m1: Bool, -m2: Bool, +e: String, +d: String, hc: {c == True{} : Bool}, hm: {m1 == True{} : Bool}) -> {pick3(c, m1, m2, e, d) == Some{K.Match{K.Mail{}, e, d}} : Maybe<&2, K.Match>}:
  match c m1:
    case True{} True{}:
      {==}
    case False{} _:
      L.absurd_ft({None{} == Some{K.Match{K.Mail{}, e, d}} : Maybe<&2, K.Match>}, hc)
    case True{} False{}:
      L.absurd_ft({pick3(True{}, False{}, m2, e, d) == Some{K.Match{K.Mail{}, e, d}} : Maybe<&2, K.Match>}, hm)

def prog_upn(c: Bool, m1: Bool, m2: Bool, +e: String, +d: String, hc: {c == True{} : Bool}, h1: {m1 == False{} : Bool}, h2: {m2 == True{} : Bool}) -> {pick3(c, m1, m2, e, d) == Some{K.Match{K.Upn{}, e, d}} : Maybe<&2, K.Match>}:
  match c m1 m2:
    case True{} False{} True{}:
      {==}
    case False{} _ _:
      L.absurd_ft({None{} == Some{K.Match{K.Upn{}, e, d}} : Maybe<&2, K.Match>}, hc)
    case True{} True{} _:
      L.absurd_tf({Some{K.Match{K.Mail{}, e, d}} == Some{K.Match{K.Upn{}, e, d}} : Maybe<&2, K.Match>}, h1)
    case True{} False{} False{}:
      L.absurd_ft({None{} == Some{K.Match{K.Upn{}, e, d}} : Maybe<&2, K.Match>}, h2)

# graph_match_soundness, for a present Graph user.
def sound_core(attribute: K.Attribute, -a: String, -u: String, -p: K.Provider, +o: String, -t: Maybe<&2, String>, +e: String, -r: String, +id: String, +mail: Maybe<&2, String>, +upn: Maybe<&2, String>, +domains: List<&2, K.Domain>, +value: String, +domain: String, +h: {K.graph_match(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains) == Some{K.Match{attribute, value, domain}} : Maybe<&2, K.Match>}) -> {Laws.graph_match_requirements(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains, attribute, value, domain) == True{} : Bool}:
  match attribute:
    case K.Mail{}:
      +c = String.eq(o, id) && Bool.not(String.is_empty(K.email_domain(e))) && K.verified_domain(K.email_domain(e), domains)
      +hc = ms_c(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), K.Mail{}, value, domain, h)
      %ms_d(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), K.Mail{}, value, domain, h) : {Laws.graph_match_requirements(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains, K.Mail{}, value, _) == True{} : Bool}
      %ms_v(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), K.Mail{}, value, domain, h) : {Laws.graph_match_requirements(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains, K.Mail{}, _, K.email_domain(e)) == True{} : Bool}
      L.all6(String.eq(o, id), String.eq(K.email_domain(e), K.email_domain(e)), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), String.eq(e, e), K.value_matches(e, mail), L.c3_1(String.eq(o, id), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), hc), L.str_eq_refl(K.email_domain(e)), L.c3_2(String.eq(o, id), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), hc), L.c3_3(String.eq(o, id), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), hc), L.str_eq_refl(e), ms_mail(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), value, domain, h))
    case K.Upn{}:
      +c = String.eq(o, id) && Bool.not(String.is_empty(K.email_domain(e))) && K.verified_domain(K.email_domain(e), domains)
      +hc = ms_c(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), K.Upn{}, value, domain, h)
      %ms_d(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), K.Upn{}, value, domain, h) : {Laws.graph_match_requirements(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains, K.Upn{}, value, _) == True{} : Bool}
      %ms_v(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), K.Upn{}, value, domain, h) : {Laws.graph_match_requirements(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains, K.Upn{}, _, K.email_domain(e)) == True{} : Bool}
      L.all6(String.eq(o, id), String.eq(K.email_domain(e), K.email_domain(e)), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), String.eq(e, e), Laws.attribute_matches(K.Upn{}, e, mail, upn), L.c3_1(String.eq(o, id), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), hc), L.str_eq_refl(K.email_domain(e)), L.c3_2(String.eq(o, id), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), hc), L.c3_3(String.eq(o, id), Bool.not(String.is_empty(K.email_domain(e))), K.verified_domain(K.email_domain(e), domains), hc), L.str_eq_refl(e), L.and_tt(K.value_matches(e, upn), Bool.not(K.value_matches(e, mail)), ms_upn2(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), value, domain, h), L.not_false(K.value_matches(e, mail), ms_upn1(c, K.value_matches(e, mail), K.value_matches(e, upn), e, K.email_domain(e), value, domain, h))))

# graph_match_progress, for a present Graph user.
def prog_core(attribute: K.Attribute, -a: String, -u: String, -p: K.Provider, +o: String, -t: Maybe<&2, String>, +e: String, -r: String, +id: String, +mail: Maybe<&2, String>, +upn: Maybe<&2, String>, +domains: List<&2, K.Domain>, +value: String, +domain: String, +h: {Laws.graph_match_requirements(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains, attribute, value, domain) == True{} : Bool}) -> {K.graph_match(K.Binding{a, u, p, o, t, e, r}, Some{K.GraphUser{id, mail, upn}}, domains) == Some{K.Match{attribute, value, domain}} : Maybe<&2, K.Match>}:
  match attribute:
    case K.Mail{}:
      +hd = L.str_eq_sound(domain, K.email_domain(e), L.c6_2(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), K.value_matches(e, mail), h))
      +hv = L.str_eq_sound(value, e, L.c6_5(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), K.value_matches(e, mail), h))
      %hd : {pick3(String.eq(o, id) && Bool.not(String.is_empty(_)) && K.verified_domain(_, domains), K.value_matches(e, mail), K.value_matches(e, upn), e, _) == Some{K.Match{K.Mail{}, value, domain}} : Maybe<&2, K.Match>}
      %hv : {pick3(String.eq(o, id) && Bool.not(String.is_empty(domain)) && K.verified_domain(domain, domains), K.value_matches(e, mail), K.value_matches(e, upn), _, domain) == Some{K.Match{K.Mail{}, value, domain}} : Maybe<&2, K.Match>}
      prog_mail(String.eq(o, id) && Bool.not(String.is_empty(domain)) && K.verified_domain(domain, domains), K.value_matches(e, mail), K.value_matches(e, upn), value, domain, L.all3(String.eq(o, id), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), L.c6_1(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), K.value_matches(e, mail), h), L.c6_3(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), K.value_matches(e, mail), h), L.c6_4(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), K.value_matches(e, mail), h)), L.c6_6(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), K.value_matches(e, mail), h))
    case K.Upn{}:
      +x6 = Laws.attribute_matches(K.Upn{}, e, mail, upn)
      +hd = L.str_eq_sound(domain, K.email_domain(e), L.c6_2(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), x6, h))
      +hv = L.str_eq_sound(value, e, L.c6_5(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), x6, h))
      +ha = L.c6_6(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), x6, h)
      %hd : {pick3(String.eq(o, id) && Bool.not(String.is_empty(_)) && K.verified_domain(_, domains), K.value_matches(e, mail), K.value_matches(e, upn), e, _) == Some{K.Match{K.Upn{}, value, domain}} : Maybe<&2, K.Match>}
      %hv : {pick3(String.eq(o, id) && Bool.not(String.is_empty(domain)) && K.verified_domain(domain, domains), K.value_matches(e, mail), K.value_matches(e, upn), _, domain) == Some{K.Match{K.Upn{}, value, domain}} : Maybe<&2, K.Match>}
      prog_upn(String.eq(o, id) && Bool.not(String.is_empty(domain)) && K.verified_domain(domain, domains), K.value_matches(e, mail), K.value_matches(e, upn), value, domain, L.all3(String.eq(o, id), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), L.c6_1(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), x6, h), L.c6_3(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), x6, h), L.c6_4(String.eq(o, id), String.eq(domain, K.email_domain(e)), Bool.not(String.is_empty(domain)), K.verified_domain(domain, domains), String.eq(value, e), x6, h)), L.not_true(K.value_matches(e, mail), L.c2_2(K.value_matches(e, upn), Bool.not(K.value_matches(e, mail)), ha)), L.c2_1(K.value_matches(e, upn), Bool.not(K.value_matches(e, mail)), ha))

# Masking.
def Laws.missing_proof_is_masked(b, allowed, now, ms):
  match b:
    case K.Binding{a, u, p, o, t, e, r}:
      {==}

def Laws.identity_mismatch_is_masked(b, p, allowed, now, ms, mismatch):
  match b p:
    case K.Binding{a, u, pr, o, t, e, r} K.Proof{pa, pu, pe, prr, c, ev}:
      L.and_false_l(String.eq(a, pa) && String.eq(u, pu) && String.eq(e, pe) && String.eq(r, prr), K.source_trust(ev, pr, o, t, e, allowed, c, now, ms), mismatch)

# Concrete Graph controls.
def Laws.graph_requires_microsoft(attribute, observed, now):
  {==}

def Laws.graph_requires_stored_tenant(attribute, observed, now):
  {==}

def Laws.graph_requires_allowed_tenant(attribute, observed, now):
  {==}

def Laws.graph_rejects_other_tenant(attribute, observed, now):
  {==}

def Laws.graph_accepts_exactly_24_hours(attribute):
  {==}

def Laws.graph_rejects_24_hours_plus_one_ms(attribute):
  {==}

def Laws.graph_rejects_future_proof(attribute):
  {==}

def Laws.graph_positive_progress(attribute, observed, now, not_future, within_day):
  L.and_tt(Nat.is_le(observed, now), Nat.is_le(Nat.sub(now, observed), 86400000n), not_future, within_day)

def Laws.graph_rejects_wrong_object(object, value, domain, mismatch):
  L.wrong_at_1(String.eq("object", object), String.eq("alex@example.com", value), Bool.not(String.is_empty(K.email_domain("alex@example.com"))), String.eq(K.email_domain("alex@example.com"), domain), K.fresh(0n, 0n), L.flip_false(object, "object", mismatch))

def Laws.graph_rejects_wrong_value(object, value, domain, mismatch):
  L.wrong_at_2(String.eq("object", object), String.eq("alex@example.com", value), Bool.not(String.is_empty(K.email_domain("alex@example.com"))), String.eq(K.email_domain("alex@example.com"), domain), K.fresh(0n, 0n), L.flip_false(value, "alex@example.com", mismatch))

def Laws.graph_rejects_wrong_domain(object, value, domain, mismatch):
  L.wrong_at_4(String.eq("object", object), String.eq("alex@example.com", value), Bool.not(String.is_empty(K.email_domain("alex@example.com"))), String.eq("example.com", domain), K.fresh(0n, 0n), L.flip_false(domain, "example.com", mismatch))

# Concrete pinned controls.
def Laws.pinned_positive_without_expiry(observed, now):
  {==}

def Laws.pinned_cannot_bypass_microsoft_binding(observed, now):
  {==}

def Laws.pinned_requires_password_provider(observed, now):
  {==}

def Laws.pinned_requires_invite_id(observed, now):
  {==}

def Laws.pinned_requires_inviter_id(observed, now):
  {==}

# Graph matching.
def Laws.graph_match_soundness(binding, user, domains, attribute, value, domain, matched):
  match binding user:
    case K.Binding{a, u, p, o, t, e, r} None{}:
      Equal.cong(Maybe<&2, K.Match>, Bool, x => m_some(x), None{}, Some{K.Match{attribute, value, domain}}, matched)
    case K.Binding{a, u, p, o, t, e, r} Some{K.GraphUser{id, mail, upn}}:
      sound_core(attribute, a, u, p, o, t, e, r, id, mail, upn, domains, value, domain, matched)

def Laws.graph_match_progress(binding, user, domains, attribute, value, domain, eligible):
  match binding user:
    case K.Binding{a, u, p, o, t, e, r} None{}:
      L.absurd_ft({None{} == Some{K.Match{attribute, value, domain}} : Maybe<&2, K.Match>}, eligible)
    case K.Binding{a, u, p, o, t, e, r} Some{K.GraphUser{id, mail, upn}}:
      prog_core(attribute, a, u, p, o, t, e, r, id, mail, upn, domains, value, domain, eligible)

def Laws.graph_match_missing_user(binding, domains):
  match binding:
    case K.Binding{a, u, p, o, t, e, r}:
      {==}

# Publication fences.
def Laws.publication_requires_both_fences(cr, r, cg, g, superseded):
  L.nand2(String.eq(cr, r), String.eq(cg, g), superseded)

def Laws.publication_positive_progress(revision, generation):
  L.and_tt(String.eq(revision, revision), String.eq(generation, generation), L.str_eq_refl(revision), L.str_eq_refl(generation))

# Backfill.
def Laws.backfill_positive_progress():
  {==}

def Laws.backfill_requires_both_records(password, admitted, system, email, invite, event):
  match password admitted system:
    case False{} _ _:
      {==}
    case True{} False{} _:
      {==}
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      match invite event:
        case None{} None{}:
          {==}
        case None{} Some{ev}:
          {==}
        case Some{K.Invite{i, pe, ac}} None{}:
          {==}
        case Some{K.Invite{i, pe, ac}} Some{ev}:
          {==}

def Laws.backfill_requires_current_eligible_account(password, admitted, system, event, invite, email, ineligible):
  match password admitted system:
    case False{} _ _:
      {==}
    case True{} False{} _:
      {==}
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      L.absurd_ft({K.pinned_backfill(True{}, True{}, False{}, event, invite, email) == False{} : Bool}, ineligible)

def Laws.backfill_rejects_unaccepted_or_unpinned_or_mismatched(inviter, event, pinned_email, email, accepted, invalid):
  %L.str_eq_sym(inviter, event) : {accepted && Bool.not(String.is_empty(pinned_email)) && _ && String.eq(email, pinned_email) == False{} : Bool}
  %L.str_eq_sym(pinned_email, email) : {accepted && Bool.not(String.is_empty(pinned_email)) && String.eq(inviter, event) && _ == False{} : Bool}
  L.rej4(accepted, String.is_empty(pinned_email), String.eq(inviter, event), String.eq(pinned_email, email), invalid)

def Laws.any_eligible_backfill_progresses(password, admitted, system, event, inviter, pinned_email, email, accepted, eligible):
  match password admitted system:
    case True{} True{} False{}:
      %L.str_eq_sym(pinned_email, email) : {accepted && Bool.not(String.is_empty(pinned_email)) && String.eq(event, inviter) && _ == True{} : Bool}
      eligible
    case False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, eligible)
    case True{} False{} _:
      L.absurd_ft({False{} == True{} : Bool}, eligible)
    case True{} True{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, eligible)

# General source laws.
def Laws.any_pinned_success_requires_provenance(account, user, provider, object, tenant, email, revision, allowed, observed, now, ms, invite, inviter, accepted):
  match provider:
    case K.Password{}:
      L.strip_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Pinned{invite, inviter}, K.Password{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), accepted)
    case K.Microsoft{}:
      L.absurd_ft({False{} == True{} : Bool}, L.strip_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Pinned{invite, inviter}, K.Microsoft{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), accepted))
    case K.Other{}:
      L.absurd_ft({False{} == True{} : Bool}, L.strip_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Pinned{invite, inviter}, K.Other{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), accepted))

def Laws.any_eligible_pinned_account_progresses(account, user, provider, object, tenant, email, revision, allowed, observed, now, ms, invite, inviter, eligible):
  match provider:
    case K.Password{}:
      L.build_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Pinned{invite, inviter}, K.Password{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), eligible)
    case K.Microsoft{}:
      L.absurd_ft({K.email_trust(K.Input{K.Binding{account, user, K.Microsoft{}, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Pinned{invite, inviter}}}, allowed, now, ms}) == True{} : Bool}, eligible)
    case K.Other{}:
      L.absurd_ft({K.email_trust(K.Input{K.Binding{account, user, K.Other{}, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Pinned{invite, inviter}}}, allowed, now, ms}) == True{} : Bool}, eligible)

def Laws.any_graph_success_requires_current_evidence(account, user, provider, object, tenant, email, revision, allowed, observed, now, ms, po, pt, attribute, value, domain, accepted):
  match provider:
    case K.Microsoft{}:
      L.assoc_true_rev(K.allowed_tenant(tenant, pt, allowed) && String.eq(object, po) && String.eq(email, value) && Bool.not(String.is_empty(K.email_domain(email))) && String.eq(K.email_domain(email), domain), Nat.is_le(observed, now), Nat.is_le(Nat.sub(now, observed), 86400000n), L.strip_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Microsoft{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), accepted))
    case K.Password{}:
      L.absurd_ft({False{} == True{} : Bool}, L.strip_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Password{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), accepted))
    case K.Other{}:
      L.absurd_ft({False{} == True{} : Bool}, L.strip_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Other{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), accepted))

def Laws.any_eligible_graph_account_progresses(account, user, provider, object, tenant, email, revision, allowed, observed, now, ms, po, pt, attribute, value, domain, eligible):
  match provider:
    case K.Microsoft{}:
      L.build_true(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Microsoft{}, object, tenant, email, allowed, observed, now, ms), L.str_eq_refl(account), L.str_eq_refl(user), L.str_eq_refl(email), L.str_eq_refl(revision), L.assoc_true(K.allowed_tenant(tenant, pt, allowed) && String.eq(object, po) && String.eq(email, value) && Bool.not(String.is_empty(K.email_domain(email))) && String.eq(K.email_domain(email), domain), Nat.is_le(observed, now), Nat.is_le(Nat.sub(now, observed), 86400000n), eligible))
    case K.Password{}:
      L.absurd_ft({K.email_trust(K.Input{K.Binding{account, user, K.Password{}, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Graph{po, pt, attribute, value, domain}}}, allowed, now, ms}) == True{} : Bool}, eligible)
    case K.Other{}:
      L.absurd_ft({K.email_trust(K.Input{K.Binding{account, user, K.Other{}, object, tenant, email, revision}, Some{K.Proof{account, user, email, revision, observed, K.Graph{po, pt, attribute, value, domain}}}, allowed, now, ms}) == True{} : Bool}, eligible)

def Laws.graph_rejects_empty_email_domain(account, user, provider, object, tenant, email, revision, allowed, observed, now, ms, po, pt, attribute, value, domain, empty):
  match provider:
    case K.Microsoft{}:
      L.build_false(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Microsoft{}, object, tenant, email, allowed, observed, now, ms), L.kill3(K.allowed_tenant(tenant, pt, allowed) && String.eq(object, po) && String.eq(email, value), String.is_empty(K.email_domain(email)), String.eq(K.email_domain(email), domain), K.fresh(observed, now), empty))
    case K.Password{}:
      L.build_false(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Password{}, object, tenant, email, allowed, observed, now, ms), {==})
    case K.Other{}:
      L.build_false(String.eq(account, account), String.eq(user, user), String.eq(email, email), String.eq(revision, revision), K.source_trust(K.Graph{po, pt, attribute, value, domain}, K.Other{}, object, tenant, email, allowed, observed, now, ms), {==})
