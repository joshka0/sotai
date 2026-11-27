import Base
import ./laws/progress-cases.bend as Original
import ./laws/revision-cases.bend as Revision
import ./laws/folder-creator-cases.bend as FolderCreator

def main() -> Bool:
  Original.main() && Revision.main() && FolderCreator.main()
