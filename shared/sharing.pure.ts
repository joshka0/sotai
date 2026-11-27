export function validSharePath(path: string): boolean {
  return !path.includes('\\') && path.split('/').every(segment => segment !== '' && segment !== '.' && segment !== '..');
}
