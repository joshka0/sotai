

  /** One real expand macro, `body` dropped in as its content. */
  export const expandMacro = (label: string, body: string, id = 1859768100): string =>
    `<div id="expander-${id}" class="expand-container"><div id="expander-control-${id}" class="expand-control">` +
    `<button type="button" id="expand-button-${id}" class="aui-button aui-button-link aui-button-link-icon-text" aria-expanded="true" aria-controls="expander-content-${id}" >` +
    `<span class="expand-icon aui-icon aui-icon-small aui-iconfont-chevron-down" aria-hidden="true"></span>` +
    `<span class="expand-control-text conf-macro-render">${label}</span></button></div>` +
    `<div role="region" id="expander-content-${id}" class="expand-content" aria-labelledby="expand-button-${id}">${body}</div></div>`;


  /** The workflow table from page 2440233005, cut to two columns and two rows. */
  export const WORKFLOW_TABLE =
    '<div class="table-wrap"><table data-table-width="1800" data-layout="default" class="confluenceTable">' +
    '<colgroup><col style="width: 167.0px;"/><col style="width: 415.0px;"/></colgroup><tbody>' +
    '<tr><th data-highlight-colour="#4c9aff" class="confluenceTh"><p style="text-align: center;"><strong>General PreSale</strong> </p></th>' +
    '<th data-highlight-colour="#e3fcef" class="confluenceTh"><p style="text-align: center;"><strong>Demand Generation</strong></p></th></tr>' +
    '<tr><td class="confluenceTd"><p><strong>BDM / Sales</strong></p></td>' +
    '<td class="confluenceTd"><p>Builds the lead flow<br/>Organizes Discovery</p></td></tr>' +
    '</tbody></table></div>';

export function fixture16():void {

}
