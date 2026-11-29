import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/agents.bend as Agents
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/exposure.bend as Exposure
import ../laws/privacy-commands.bend as PC
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./manage.bend as M
import ./invisible.bend as HV
import ./hidden-del.bend as HD
import ./folder-hidden.bend as FH
import ./ts-lib.bend as TS

def rec_inv(+xs: List<&2, T.Fact>, +u: Nat, +t: Nat, +who: T.Subject, +rank: Nat, inv: {V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t) == False{} : Bool}) -> {D.recover(xs, u, t, who) == False{} : Bool}:
  M.rec_false(xs, u, t, who, rank, L.and_false_r(Sub.admin(xs, u), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t), inv))

def admin_off(ad: Bool, al: Bool, e: {ad && al && True{} == False{} : Bool}, alive: {al == True{} : Bool}) -> {ad == False{} : Bool}:
  match ad al:
    case True{} True{}:
      L.absurd({True{} == False{} : Bool}, e)
    case True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, alive)
    case False{} _:
      {==}

def admin_invis(+xs: List<&2, T.Fact>, +u: Nat, +t: Nat, inv: {V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t) == False{} : Bool}, alive: {Tree.alive(xs, t) == True{} : Bool}) -> {Sub.admin(xs, u) == False{} : Bool}:
  admin_off(Sub.admin(xs, u), Tree.alive(xs, t), M.no_recovery(Sub.admin(xs, u), Tree.alive(xs, t), True{}, V.granted_role(xs, T.Request{T.User{u}, 0n, None{}}, t), L.and_false_r(Sub.admin(xs, u), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t), inv)), alive)

def person_rej(+xs: List<&2, T.Fact>, +u: Nat, op: PC.Attempt, +t: Nat, +at: Nat, +inv: {Auth.visible(xs, T.Person{u}, t) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {O.rej(C.person_decision(xs, u, PC.at_resource(op, t), at)) == True{} : Bool}:
  match op:
    case PC.TryGrant{+who, +rank}:
      M.gd_forbid(xs, u, t, who, rank, False{}, O.or_false(D.manages(xs, u, t), D.recover(xs, u, t, who), M.not_manages(xs, u, t, HV.invis_person(xs, u, T.Manage{}, t, inv)), rec_inv(xs, u, t, who, rank, inv)))
    case PC.TryRevoke{+who}:
      M.gd_forbid(xs, u, t, who, 0n, True{}, O.or_false(D.manages(xs, u, t), D.recover(xs, u, t, who), M.not_manages(xs, u, t, HV.invis_person(xs, u, T.Manage{}, t, inv)), rec_inv(xs, u, t, who, 0n, inv)))
    case PC.TryRestrict{}:
      FH.reject_case(xs, u, t, ts, inv, Tree.alive(xs, t) && Nat.is_ge(Tree.node_kind(xs, t), 3n), {==})
    case PC.TryUnrestrict{}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_ge(Tree.node_kind(xs, t), 3n), D.manages(xs, u, t), M.not_manages(xs, u, t, HV.invis_person(xs, u, T.Manage{}, t, inv)))
    case PC.TryPublish{}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_gt(t, 0n), D.manages(xs, u, t), M.not_manages(xs, u, t, HV.invis_person(xs, u, T.Manage{}, t, inv)))
    case PC.TryUnpublish{}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_gt(t, 0n), D.manages(xs, u, t), M.not_manages(xs, u, t, HV.invis_person(xs, u, T.Manage{}, t, inv)))
    case PC.TryCreateLink{+ex}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_ge(Tree.node_kind(xs, t), 3n), Auth.can(xs, T.Person{u}, T.Share{}, t), HV.invis_can(xs, T.Person{u}, T.Share{}, t, inv))
    case PC.TryCreateFolder{}:
      Dec.vt_req(Tree.parent_valid(xs, t, False{}), Auth.can(xs, T.Person{u}, T.Create{}, t), HV.invis_can(xs, T.Person{u}, T.Create{}, t, inv))
    case PC.TryCreatePage{}:
      Dec.vt_req(Tree.parent_valid(xs, t, True{}), Auth.can(xs, T.Person{u}, T.Create{}, t), HV.invis_can(xs, T.Person{u}, T.Create{}, t, inv))
    case PC.TryCreateAgent{+mx}:
      Dec.vt_off(D.ceiling_valid(xs, mx, Some{[t]}) && D.ceiling_visible(xs, u, Some{[t]}), T.Permit{}, L.and_false_r(D.ceiling_valid(xs, mx, Some{[t]}), D.ceiling_visible(xs, u, Some{[t]}), L.and_false_l(V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t), True{}, inv)))
    case PC.TryEditAgent{+ag, +mx}:
      Dec.gate(D.agent_known_to(xs, u, ag), D.valid_then(Agents.live(xs, ag) && D.ceiling_valid(xs, mx, Some{[t]}) && D.ceiling_visible(xs, u, Some{[t]}), D.require(Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, ag)), u))), T.NotFoundReason{}, Dec.vt_off(Agents.live(xs, ag) && D.ceiling_valid(xs, mx, Some{[t]}) && D.ceiling_visible(xs, u, Some{[t]}), D.require(Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, ag)), u)), L.and_false_r(Agents.live(xs, ag) && D.ceiling_valid(xs, mx, Some{[t]}), D.ceiling_visible(xs, u, Some{[t]}), L.and_false_l(V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t), True{}, inv))))
    case PC.TryDelete{}:
      HD.del_shape(Tree.alive(xs, t) && Nat.is_gt(t, 0n), Nat.is_eq(Tree.node_kind(xs, t), 2n), Sub.admin(xs, u) || Auth.can(xs, T.Person{u}, T.Manage{}, t), Auth.all_below(V.candidates(xs), xs, T.Person{u}, t, T.Read{}), Auth.all_below(V.candidates(xs), xs, T.Person{u}, t, T.Delete{}), hv => hk => O.or_false(Sub.admin(xs, u), Auth.can(xs, T.Person{u}, T.Manage{}, t), admin_invis(xs, u, t, inv, L.and_l(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv)), HV.invis_can(xs, T.Person{u}, T.Manage{}, t, inv)), +hv => hk => HD.all_below_false(V.candidates(xs), xs, T.Person{u}, t, T.Read{}, HD.cand_t(xs, t, L.and_l(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv), L.and_r(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv), hk), L.and_l(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv), HV.invis_can(xs, T.Person{u}, T.Read{}, t, inv)))
    case PC.TryMoveSource{+d}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_ge(Tree.node_kind(xs, t), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, t), 4n)) && Bool.not(Tree.beneath(xs, t, d)), Auth.can(xs, T.Person{u}, T.MoveContent{}, t) && Auth.can(xs, T.Person{u}, T.Create{}, d) && (Bool.not(Exposure.widens(xs, t, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, t)), L.and_false_l(Auth.can(xs, T.Person{u}, T.MoveContent{}, t) && Auth.can(xs, T.Person{u}, T.Create{}, d), Bool.not(Exposure.widens(xs, t, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, t), L.and_false_l(Auth.can(xs, T.Person{u}, T.MoveContent{}, t), Auth.can(xs, T.Person{u}, T.Create{}, d), HV.invis_can(xs, T.Person{u}, T.MoveContent{}, t, inv))))
    case PC.TryMoveDestination{+src}:
      Dec.vt_req(Tree.alive(xs, src) && Nat.is_ge(Tree.node_kind(xs, src), 3n) && Tree.parent_valid(xs, t, Nat.is_eq(Tree.node_kind(xs, src), 4n)) && Bool.not(Tree.beneath(xs, src, t)), Auth.can(xs, T.Person{u}, T.MoveContent{}, src) && Auth.can(xs, T.Person{u}, T.Create{}, t) && (Bool.not(Exposure.widens(xs, src, t, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, src)), L.and_false_l(Auth.can(xs, T.Person{u}, T.MoveContent{}, src) && Auth.can(xs, T.Person{u}, T.Create{}, t), Bool.not(Exposure.widens(xs, src, t, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, src), L.and_false_r(Auth.can(xs, T.Person{u}, T.MoveContent{}, src), Auth.can(xs, T.Person{u}, T.Create{}, t), HV.invis_can(xs, T.Person{u}, T.Create{}, t, inv))))

def token_rej(+xs: List<&2, T.Fact>, +a: Nat, op: PC.Attempt, +t: Nat, +at: Nat, +inv: {Auth.visible(xs, T.Token{a}, t) == False{} : Bool}) -> {O.rej(C.token_decision(xs, a, PC.at_resource(op, t), at)) == True{} : Bool}:
  match op:
    case PC.TryGrant{+who, +rank}:
      Dec.gate_off(Auth.can(xs, T.Token{a}, T.Share{}, t), C.token_grant_finish(who, False{}, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, a)), t, who, rank, False{})), T.Forbidden{}, HV.invis_can(xs, T.Token{a}, T.Share{}, t, inv))
    case PC.TryRevoke{+who}:
      Dec.gate_off(Auth.can(xs, T.Token{a}, T.Share{}, t), C.token_grant_finish(who, True{}, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, a)), t, who, 0n, True{})), T.Forbidden{}, HV.invis_can(xs, T.Token{a}, T.Share{}, t, inv))
    case PC.TryRestrict{}:
      {==}
    case PC.TryUnrestrict{}:
      {==}
    case PC.TryPublish{}:
      {==}
    case PC.TryUnpublish{}:
      {==}
    case PC.TryCreateLink{+ex}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_ge(Tree.node_kind(xs, t), 3n), Auth.can(xs, T.Token{a}, T.Share{}, t), HV.invis_can(xs, T.Token{a}, T.Share{}, t, inv))
    case PC.TryCreateFolder{}:
      Dec.vt_req(Tree.parent_valid(xs, t, False{}), Auth.can(xs, T.Token{a}, T.Create{}, t), HV.invis_can(xs, T.Token{a}, T.Create{}, t, inv))
    case PC.TryCreatePage{}:
      Dec.vt_req(Tree.parent_valid(xs, t, True{}), Auth.can(xs, T.Token{a}, T.Create{}, t), HV.invis_can(xs, T.Token{a}, T.Create{}, t, inv))
    case PC.TryCreateAgent{+mx}:
      {==}
    case PC.TryEditAgent{+ag, +mx}:
      {==}
    case PC.TryDelete{}:
      HD.del_shape(Tree.alive(xs, t) && Nat.is_gt(t, 0n), Nat.is_eq(Tree.node_kind(xs, t), 2n), False{} || Auth.can(xs, T.Token{a}, T.Manage{}, t), Auth.all_below(V.candidates(xs), xs, T.Token{a}, t, T.Read{}), Auth.all_below(V.candidates(xs), xs, T.Token{a}, t, T.Delete{}), hv => hk => O.or_false(False{}, Auth.can(xs, T.Token{a}, T.Manage{}, t), {==}, HV.invis_can(xs, T.Token{a}, T.Manage{}, t, inv)), +hv => hk => HD.all_below_false(V.candidates(xs), xs, T.Token{a}, t, T.Read{}, HD.cand_t(xs, t, L.and_l(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv), L.and_r(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv), hk), L.and_l(Tree.alive(xs, t), Nat.is_gt(t, 0n), hv), HV.invis_can(xs, T.Token{a}, T.Read{}, t, inv)))
    case PC.TryMoveSource{+d}:
      Dec.vt_req(Tree.alive(xs, t) && Nat.is_ge(Tree.node_kind(xs, t), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, t), 4n)) && Bool.not(Tree.beneath(xs, t, d)), Auth.can(xs, T.Token{a}, T.MoveContent{}, t) && Auth.can(xs, T.Token{a}, T.Create{}, d) && (Bool.not(Exposure.widens(xs, t, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, t)), L.and_false_l(Auth.can(xs, T.Token{a}, T.MoveContent{}, t) && Auth.can(xs, T.Token{a}, T.Create{}, d), Bool.not(Exposure.widens(xs, t, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, t), L.and_false_l(Auth.can(xs, T.Token{a}, T.MoveContent{}, t), Auth.can(xs, T.Token{a}, T.Create{}, d), HV.invis_can(xs, T.Token{a}, T.MoveContent{}, t, inv))))
    case PC.TryMoveDestination{+src}:
      Dec.vt_req(Tree.alive(xs, src) && Nat.is_ge(Tree.node_kind(xs, src), 3n) && Tree.parent_valid(xs, t, Nat.is_eq(Tree.node_kind(xs, src), 4n)) && Bool.not(Tree.beneath(xs, src, t)), Auth.can(xs, T.Token{a}, T.MoveContent{}, src) && Auth.can(xs, T.Token{a}, T.Create{}, t) && (Bool.not(Exposure.widens(xs, src, t, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, src)), L.and_false_l(Auth.can(xs, T.Token{a}, T.MoveContent{}, src) && Auth.can(xs, T.Token{a}, T.Create{}, t), Bool.not(Exposure.widens(xs, src, t, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, src), L.and_false_r(Auth.can(xs, T.Token{a}, T.MoveContent{}, src), Auth.can(xs, T.Token{a}, T.Create{}, t), HV.invis_can(xs, T.Token{a}, T.Create{}, t, inv))))

def system_rej(+xs: List<&2, T.Fact>, sign: Bool, op: PC.Attempt, +t: Nat, -at: Nat) -> {O.rej(C.decision(xs, Bool.pick(T.Actor, sign, T.SignIn{}, T.Sync{}), PC.at_resource(op, t), at)) == True{} : Bool}:
  match sign:
    case True{}:
      match op:
        case PC.TryGrant{+who, +rank}:
          {==}
        case PC.TryRevoke{+who}:
          {==}
        case PC.TryRestrict{}:
          {==}
        case PC.TryUnrestrict{}:
          {==}
        case PC.TryPublish{}:
          {==}
        case PC.TryUnpublish{}:
          {==}
        case PC.TryCreateLink{+ex}:
          {==}
        case PC.TryCreateFolder{}:
          {==}
        case PC.TryCreatePage{}:
          {==}
        case PC.TryCreateAgent{+mx}:
          {==}
        case PC.TryEditAgent{+ag, +mx}:
          {==}
        case PC.TryDelete{}:
          {==}
        case PC.TryMoveSource{+d}:
          {==}
        case PC.TryMoveDestination{+src}:
          {==}
    case False{}:
      match op:
        case PC.TryGrant{+who, +rank}:
          {==}
        case PC.TryRevoke{+who}:
          {==}
        case PC.TryRestrict{}:
          {==}
        case PC.TryUnrestrict{}:
          {==}
        case PC.TryPublish{}:
          {==}
        case PC.TryUnpublish{}:
          {==}
        case PC.TryCreateLink{+ex}:
          {==}
        case PC.TryCreateFolder{}:
          {==}
        case PC.TryCreatePage{}:
          {==}
        case PC.TryCreateAgent{+mx}:
          {==}
        case PC.TryEditAgent{+ag, +mx}:
          {==}
        case PC.TryDelete{}:
          {==}
        case PC.TryMoveSource{+d}:
          {==}
        case PC.TryMoveDestination{+src}:
          {==}
