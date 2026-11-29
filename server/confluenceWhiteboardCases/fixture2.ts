import { whiteboardDocumentToSvg } from "../confluenceWhiteboard.js";
import { makeDoc } from './common1.js';

  export const { svg, elementCount } = whiteboardDocumentToSvg(makeDoc());

export function fixture2():void {

}
