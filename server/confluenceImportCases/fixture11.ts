import { buildTurndownService, convertPageHtml } from "../confluenceImport.js";
import { NOOP_CTX } from './common0.js';

  export const md = (html: string): string => convertPageHtml(buildTurndownService(), html, NOOP_CTX);

export function fixture11():void {

}
