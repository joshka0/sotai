import { extractConfluenceAttachmentName, type PageConversionContext } from "../confluenceImport.js";

  export const PDF_ASSET = { url: '/a/abc123/Product_Overview%20(1).pdf', filename: 'Product_Overview (1).pdf', isImage: false };

  export const assetCtx: PageConversionContext = {
    resolveLink: () => undefined,
    resolveImage: () => undefined,
    resolveAsset: (url) => (extractConfluenceAttachmentName(url)?.startsWith('Product_Overview') ? PDF_ASSET : undefined),
  };

export function fixture17():void {

}
