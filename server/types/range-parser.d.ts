declare module 'range-parser' {
  interface Range { start: number; end: number }

  interface Ranges extends Array<Range> { type: string }

  export default function parseRange(size: number, value: string, options?: {combine?:boolean}): Ranges | -1 | -2;
}
