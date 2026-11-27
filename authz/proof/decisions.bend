import Base
import ../kernel/types.bend as T
import ../kernel/delegation.bend as D
import ./logic.bend as L
import ./outcomes.bend as O

# The Bool skeleton of D.membership.
def mshape(+auth: Bool, +g0: Bool, +sb: Bool, +v: Bool, +cyc: Bool) -> T.Decision:
  Bool.pick(T.Decision, auth, Bool.pick(T.Decision, g0, T.Reject{T.SystemGroup{}}, Bool.pick(T.Decision, sb, T.Reject{T.SyncOnly{}}, D.valid_then(v, Bool.pick(T.Decision, cyc, T.Reject{T.Cycle{}}, D.require(auth))))), T.Reject{T.Forbidden{}})

def m_unauth(-g0: Bool, -sb: Bool, -v: Bool, -cyc: Bool) -> {O.rej(mshape(False{}, g0, sb, v, cyc)) == True{} : Bool}:
  {==}

def m_g0(auth: Bool, -sb: Bool, -v: Bool, -cyc: Bool) -> {O.rej(mshape(auth, True{}, sb, v, cyc)) == True{} : Bool}:
  match auth:
    case True{}:
      {==}
    case False{}:
      {==}

def m_sb(auth: Bool, g0: Bool, -v: Bool, -cyc: Bool) -> {O.rej(mshape(auth, g0, True{}, v, cyc)) == True{} : Bool}:
  match auth g0:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} _:
      {==}

def m_cyc(cyc: Bool, auth: Bool, g0: Bool, sb: Bool, v: Bool, e: {cyc == True{} : Bool}) -> {O.rej(mshape(auth, g0, sb, v, cyc)) == True{} : Bool}:
  match cyc:
    case False{}:
      L.absurd_ft({O.rej(mshape(auth, g0, sb, v, False{})) == True{} : Bool}, e)
    case True{}:
      match auth g0 sb v:
        case True{} True{} _ _:
          {==}
        case True{} False{} True{} _:
          {==}
        case True{} False{} False{} True{}:
          {==}
        case True{} False{} False{} False{}:
          {==}
        case False{} _ _ _:
          {==}

# A gate pick whose open branch rejects.
def gate(b: Bool, -x: T.Decision, -r: T.Reason, e: {O.rej(x) == True{} : Bool}) -> {O.rej(Bool.pick(T.Decision, b, x, T.Reject{r})) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      {==}

def gate_off(b: Bool, -x: T.Decision, -r: T.Reason, e: {b == False{} : Bool}) -> {O.rej(Bool.pick(T.Decision, b, x, T.Reject{r})) == True{} : Bool}:
  match b:
    case True{}:
      L.absurd({O.rej(x) == True{} : Bool}, e)
    case False{}:
      {==}

# valid_then(k, require(a)) with a refused authority.
def vt_req(k: Bool, a: Bool, e: {a == False{} : Bool}) -> {O.rej(D.valid_then(k, D.require(a))) == True{} : Bool}:
  match k a:
    case True{} True{}:
      L.absurd({O.rej(T.Permit{}) == True{} : Bool}, e)
    case True{} False{}:
      {==}
    case False{} _:
      {==}

def vt(k: Bool, -x: T.Decision, e: {O.rej(x) == True{} : Bool}) -> {O.rej(D.valid_then(k, x)) == True{} : Bool}:
  match k:
    case True{}:
      e
    case False{}:
      {==}

def require_off(-a: Bool, e: {a == False{} : Bool}) -> {O.rej(D.require(a)) == True{} : Bool}:
  %Equal.sym(Bool, a, False{}, e) : {O.rej(D.require(_)) == True{} : Bool}
  {==}

def vt_off(k: Bool, -x: T.Decision, e: {k == False{} : Bool}) -> {O.rej(D.valid_then(k, x)) == True{} : Bool}:
  match k:
    case True{}:
      L.absurd({O.rej(D.valid_then(True{}, x)) == True{} : Bool}, e)
    case False{}:
      {==}

def pick_same(b: Bool, -x: T.Decision, -r: T.Reason, e: {x == T.Reject{r} : T.Decision}) -> {Bool.pick(T.Decision, b, x, T.Reject{r}) == T.Reject{r} : T.Decision}:
  match b:
    case True{}:
      e
    case False{}:
      {==}

def gate_permit(b: Bool, -x: T.Decision, -r: T.Reason, eb: {b == True{} : Bool}, ex: {x == T.Permit{} : T.Decision}) -> {Bool.pick(T.Decision, b, x, T.Reject{r}) == T.Permit{} : T.Decision}:
  match b:
    case True{}:
      ex
    case False{}:
      L.absurd_ft({Bool.pick(T.Decision, False{}, x, T.Reject{r}) == T.Permit{} : T.Decision}, eb)

def vt_req_permit(-k: Bool, -a: Bool, ek: {k == True{} : Bool}, ea: {a == True{} : Bool}) -> {D.valid_then(k, D.require(a)) == T.Permit{} : T.Decision}:
  %Equal.sym(Bool, k, True{}, ek) : {D.valid_then(_, D.require(a)) == T.Permit{} : T.Decision}
  %Equal.sym(Bool, a, True{}, ea) : {D.valid_then(True{}, D.require(_)) == T.Permit{} : T.Decision}
  {==}

def m_v(auth: Bool, g0: Bool, sb: Bool, v: Bool, -cyc: Bool, e: {v == False{} : Bool}) -> {O.rej(mshape(auth, g0, sb, v, cyc)) == True{} : Bool}:
  match auth g0 sb v:
    case True{} False{} False{} True{}:
      L.absurd({O.rej(mshape(True{}, False{}, False{}, True{}, cyc)) == True{} : Bool}, e)
    case True{} False{} False{} False{}:
      {==}
    case True{} False{} True{} _:
      {==}
    case True{} True{} _ _:
      {==}
    case False{} _ _ _:
      {==}
