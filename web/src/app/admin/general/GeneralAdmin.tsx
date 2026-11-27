import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { isUiLanguage, languageName, UI_LANGUAGES } from '../../../i18n/languages';
import type { InstanceLanguageBody } from '@shared/contracts';
import { request } from '../../api-request';
import { useAuth } from '../../auth/AuthProvider';
import { useSessionProjection, useSessionState } from '../../fk/session/projection';
import { useDocumentTitle } from '../../hooks';
import { PageHeader } from '../../ui/PageHeader';
import { Select } from '../../ui/Select';
import { useToast } from '../../ui/Toast';
import '../../i18n/register';

/** `/admin/general` — the settings of the whole instance, for instance administrators. Today: the default interface language. */
export function GeneralAdmin() {
  const { t } = useTranslation('app');
  const { user } = useAuth();
  useDocumentTitle(t('admin.general.title'));

  if (!user.isAdmin) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-sm text-muted dark:text-muted">{t('admin.noAccess')}</p>
        <Link to="/" className="text-sm text-accent underline underline-offset-2 dark:text-accent">
          {t('admin.backHome')}
        </Link>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto bg-page">
      <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
        <PageHeader title={t('admin.general.title')} />
        <DefaultLanguage />
      </main>
    </div>
  );
}

/**
 * The default comes from the session state. Saving reads that state again, and every other open session reads it on its
 * next refresh: people with no language of their own follow the new default; people who chose one keep it.
 */
function DefaultLanguage() {
  const { t } = useTranslation('app');
  const showToast = useToast();
  const { refresh } = useSessionProjection();
  const state = useSessionState();

  const save = useMutation({
    mutationFn: (lang: InstanceLanguageBody['lang']) =>
      request<InstanceLanguageBody>('/api/admin/instance-language', { method: 'PUT', body: JSON.stringify({ lang }) }),
    onSuccess: () => refresh(),
    onError: () => showToast(t('admin.general.saveFailed')),
  });

  return (
    <label className="flex max-w-xs flex-col gap-1 text-xs font-medium text-muted dark:text-muted">
      {t('admin.general.language')}
      <Select
        value={state?.instanceLanguage ?? ''}
        disabled={save.isPending || !state}
        onChange={(e) => save.mutate(isUiLanguage(e.target.value) ? e.target.value : null)}
      >
        <option value="">{t('admin.general.languageNone')}</option>
        {UI_LANGUAGES.map((lang) => <option key={lang} value={lang}>{languageName(lang)}</option>)}
      </Select>
    </label>
  );
}
