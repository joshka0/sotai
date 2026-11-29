------------------------------ MODULE PageDocs ------------------------------
(***************************************************************************)
(* Text for PageWriteOrder. Text is a Yjs document, abstracted   *)
(* as items <<label, gen>>. A document is [ins, del]: inserted items and   *)
(* tombstones. Its text is the set of labels of live items. A merge is the *)
(* union of both sets, as Y.applyUpdate. Each request inserts items with   *)
(* its own `gen`, as Yjs gives each request a new client clock, so an item *)
(* id is unique even when a later request inserts the same text again.     *)
(***************************************************************************)
EXTENDS Integers

\* Generation of the items each writer inserts: one per request.
Gen == [room |-> 0, put |-> 1, restore |-> 2, mcp |-> 3, put2 |-> 4, relink |-> 5,
        seed |-> 6, untrash |-> 7]

Doc0 == [ins |-> {<<"a", 0>>}, del |-> {}]
EmptyDoc == [ins |-> {}, del |-> {}]
Alive(d) == d.ins \ d.del
Text(d) == {i[1] : i \in Alive(d)}
Merge(a, b) == [ins |-> a.ins \cup b.ins, del |-> a.del \cup b.del]
\* A full-body replace applied as a diff to document d (applyMarkdownUpdate).
Replace(d, T, g) ==
    [ins |-> d.ins \cup {<<l, g>> : l \in T \ Text(d)},
     del |-> d.del \cup {i \in Alive(d) : i[1] \notin T}]
\* A new Yjs document built from text alone: it has no tombstones.
Fresh(T, g) == [ins |-> {<<l, g>> : l \in T}, del |-> {}]

=============================================================================
