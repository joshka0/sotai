

  export const cellOf = (md: string, row = 2): string => {
    const line = md.split('\n').filter((l) => l.startsWith('|'))[row] ?? '';

    return line;
  };

export function fixture15():void {

}
