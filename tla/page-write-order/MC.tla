---------------------------------- MODULE MC ----------------------------------
(* The checked instances (MC.cfg, MC-structure.cfg, mutants/*.cfg): one text  *)
(* page at path p1, one collab room that types one edit, and the requests in  *)
(* `Active`. Each request runs at most once, at any moment.                   *)
EXTENDS PageWriteOrder, TLC
================================================================================
