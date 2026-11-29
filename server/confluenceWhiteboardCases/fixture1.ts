import { convertWhiteboardDocument } from "../confluenceWhiteboard.js";
import { makeDoc } from './common1.js';
import { byId } from './common2.js';

  export const { scene, warnings } = convertWhiteboardDocument(makeDoc());

  export const els = byId(scene);

export function fixture1():void {

}
