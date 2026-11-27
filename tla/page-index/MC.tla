---------------------------------- MODULE MC ----------------------------------
(* Values for the checked instances: the cfg files here, in findings/   *)
(* and in mutants/.                                                       *)
(* Page "b" links to page "a" with a fragment; LinksBoth adds "a" to "b".  *)
EXTENDS PageIndex

PagesAB == {"a", "b"}
SameSpace == [p \in PagesAB |-> "s1"]
CrossSpace == [p \in PagesAB |-> IF p = "a" THEN "s1" ELSE "s2"]
NoLinks == {}
LinkBA == {<<"b", "a">>}
LinksBoth == {<<"b", "a">>, <<"a", "b">>}
OrderAB == <<"a", "b">>
GenSame == [s \in {"s1"} |-> 1]
GenCross == [s \in {"s1", "s2"} |-> 1]
\* Space s1 has no generation row yet: a link names a space that does not exist.
GenAbsentS1 == [s \in {"s1", "s2"} |-> IF s = "s1" THEN 0 ELSE 1]

W1 == {"w1"}
W12 == {"w1", "w2"}
W123 == {"w1", "w2", "w3"}

OnA == [w \in W123 |-> "a"]
OnB == [w \in W123 |-> "b"]
AThenB == [w \in W123 |-> IF w = "w1" THEN "a" ELSE "b"]
BThenA == [w \in W123 |-> IF w = "w1" THEN "b" ELSE "a"]
AAB == [w \in W123 |-> IF w = "w3" THEN "b" ELSE "a"]

AllFlush == [w \in W123 |-> "flush"]
RestFlush == [w \in W123 |-> IF w = "w1" THEN "rest" ELSE "flush"]
PropRest == [w \in W123 |-> IF w = "w1" THEN "prop" ELSE "rest"]
RestPropFlush == [w \in W123 |-> CASE w = "w1" -> "rest" [] w = "w2" -> "prop" [] OTHER -> "flush"]
================================================================================
