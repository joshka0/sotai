import Base
import ./progress-cases.bend as Cases
import ./revision-cases.bend as Revision

# The same twelve original obligations, consolidated without removing cases.
law original_progress: {Cases.main() == True{} : Bool}
law revision_progress: {Revision.main() == True{} : Bool}
