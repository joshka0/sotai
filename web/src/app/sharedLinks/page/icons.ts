import { type Html, type HtmlBuilder } from 'foldkit/html';
import { drawShape } from '../../sidebar/page/icons';

export { icon } from '../../sidebar/page/icons';

/** The arrow of the lucide-react icons (ISC) that the sidebar set has no shape for. */
export const backIcon = <Message>(h: HtmlBuilder<Message>): Html =>
  drawShape(h, [['path', { d: 'm12 19-7-7 7-7' }], ['path', { d: 'M19 12H5' }]], 'size-4');
