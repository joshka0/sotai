

  export const infoMacro = (kind: string, label: string, body: string): string =>
    `<div role="region" aria-label="${label}" class="confluence-information-macro  confluence-information-macro-${kind}" >` +
    `<span role="presentation" class="aui-icon aui-icon-small aui-iconfont-warning confluence-information-macro-icon" ></span>` +
    `<div class="confluence-information-macro-body"><p>${body}</p></div></div>`;

export function fixture13():void {

}
