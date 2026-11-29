/**
 * The `.base` text a new base page gets when the caller sends none: a table of the `.md` pages, newest first,
 * limited to the folder it is created in. It never lists `.base` files, so a base does not list itself.
 */
export function starterBaseText(parentPath: string): string {
  const folder = parentPath ? `    - file.inFolder(${JSON.stringify(parentPath)})\n` : '';

  return (
    `filters:\n  and:\n${folder}    - file.ext == "md"\n` +
    'views:\n  - type: table\n    name: Table\n    order:\n      - file.name\n      - file.folder\n      - file.tags\n      - file.mtime\n    sort:\n      - property: file.mtime\n        direction: DESC\n'
  );
}
