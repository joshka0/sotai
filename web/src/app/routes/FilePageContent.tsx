import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { officeFormat, type PageDoc } from '@shared/contracts';
import { mountArtifactFrame } from '../ui/artifactFrame';
import { PageChrome } from '../page-meta/PageChrome';
import { PagePropertiesPopover } from '../properties/PropertiesPanel';
import { ReplaceFileDropZone } from '../files/ReplaceFileDropZone';
import { PdfView } from './PdfView';
import { OfficeView } from './OfficeView';

export function ArtifactPageView({ data }: { data: PageDoc }) {
  const { t } = useTranslation('app');
  const artifactContainer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (data?.kind !== 'artifact' || !artifactContainer.current) return;

    return mountArtifactFrame(artifactContainer.current, {
      pageId: data.id, title: data.title, enabled: data.artifact?.enabled === true, lastEditor: data.artifact?.lastEditor ?? null,
      labels: { sandboxed: t('artifacts.sandboxed'), editor: t('artifacts.editor'), unknownEditor: t('artifacts.unknownEditor'),
        stop: t('artifacts.stop'), download: t('artifacts.download'), openLink: t('artifacts.openLink'), cancel: t('artifacts.cancel') },
    });
  }, [data?.id, data?.kind, data?.title, data?.updatedAt, data?.artifact?.enabled, data?.artifact?.lastEditor, t]);

  return <div ref={artifactContainer} className="ph-no-capture h-full min-h-0" />;
}

export function FilePageContent({ data, editable, chromeEditable, canManageTypes }: {
  data: PageDoc; editable: boolean; chromeEditable: boolean; canManageTypes: boolean;
}) {
  if (data.kind === 'artifact') return <ArtifactPageView data={data} />;

  return (
    <div className="flex h-full flex-col">
      <PageChrome pageId={data.id} space={data.space} icon={data.icon} canEdit={editable} allowCover={false} compact />
      <PagePropertiesPopover pageId={data.id} space={data.space} canEdit={chromeEditable} canManageTypes={canManageTypes} />
      <ReplaceFileDropZone space={data.space} pageId={data.id} pagePath={data.path} canEdit={chromeEditable} className="ph-no-capture min-h-0 flex-1">
        {data.kind === 'pdf'
          ? <PdfView pageId={data.id} title={data.title} version={data.updatedAt} />
          : <OfficeView pageId={data.id} title={data.title} format={officeFormat(data.path) ?? 'docx'} version={data.updatedAt} />}
      </ReplaceFileDropZone>
    </div>
  );
}
