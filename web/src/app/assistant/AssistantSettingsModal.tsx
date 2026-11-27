import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { api, ApiError } from '../api';
import { useApiErrorText } from '../errorText';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LabeledInput } from '../ui/LabeledInput';
import { RuntimeSummary } from './RuntimeSummary';
import { cursorSettings } from './runtimeModes';
import '../i18n/register';
import { Select } from '../ui/Select';
import { Spinner } from '../ui/Spinner';

export interface AssistantSettingsModalProps {
  onClose: () => void;
  /** The space the chat is opened in (null/omitted outside a space), so a shared space key is reported as the source. */
  space?: string | null;
}

const SETTINGS_PREFIX_KEY = ['assistant', 'settings'] as const;

/**
 * «Sotai AI (Cursor)» — personal-key connection + model choice, opened both
 * from UserMenu's tools section and from AssistantPanel's own "not
 * configured" plate. Ported from a sibling project's account/cursor-page.tsx,
 * trimmed to Sotai's slimmer contract: no system-access matrix,
 * personalization or explain-mode toggle — those aren't in this round's
 * AssistantSettings shape (shared/contracts.ts).
 *
 * Besides the personal key it reports where the key in use really comes from
 * (own / space / instance / server), and when the instance admin turned personal
 * keys off (`personalKeysAllowed: false`) it hides the key form and says that the
 * shared key is used for everyone — only the model choice stays.
 */
export function AssistantSettingsModal({ onClose, space = null }: AssistantSettingsModalProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const [apiKey, setApiKey] = useState('');
  const [confirmingForget, setConfirmingForget] = useState(false);

  const settingsKey = [...SETTINGS_PREFIX_KEY, space] as const;
  const settings = useQuery({ queryKey: settingsKey, queryFn: () => api.getAssistantSettings(space) });
  // Only the Cursor runtime has keys and a model choice here; Off and Bedrock are summarized instead.
  const data = settings.data;
  const current = cursorSettings(data);
  const models = useQuery({ queryKey: ['assistant', 'models', space], queryFn: () => api.getAssistantModels(space), enabled: Boolean(current) });
  // The instance admin turned personal keys off: the shared key serves everyone, a personal key is not used.
  const personalDisabled = current?.personalKeysAllowed === false;
  const sharedInUse = current?.apiKeySource === 'space' || current?.apiKeySource === 'instance';

  const saveKey = useMutation({
    mutationFn: (key: string) => api.saveAssistantKey(key),
    onSuccess: (result) => {
      setApiKey('');
      void queryClient.invalidateQueries({ queryKey: SETTINGS_PREFIX_KEY });
      void queryClient.invalidateQueries({ queryKey: ['assistant', 'models'] });
      showToast(t('assistant.settings.savedAs', { name: result.apiKeyName ?? '' }), 'info');
    },
    onError: (err) => {
      showToast(err instanceof ApiError && err.status === 400 ? t('assistant.settings.checkFailed') : errorText(err, 'assistant.settings.saveFailed'));
    },
  });

  const checkKey = useMutation({
    mutationFn: () => api.checkAssistantKey(undefined, space),
    onSuccess: (result) => {
      showToast(result.ok ? t('assistant.settings.checkOk', { name: result.apiKeyName ?? '' }) : t('assistant.settings.checkFailed'), result.ok ? 'info' : 'error');
    },
    onError: (err) => showToast(errorText(err, 'assistant.settings.checkFailed')),
  });

  const forgetKey = useMutation({
    mutationFn: () => api.deleteAssistantKey(),
    onSuccess: () => {
      setConfirmingForget(false);
      void queryClient.invalidateQueries({ queryKey: SETTINGS_PREFIX_KEY });
      void queryClient.invalidateQueries({ queryKey: ['assistant', 'models'] });
    },
    onError: (err) => {
      setConfirmingForget(false);
      showToast(errorText(err, 'assistant.settings.forgetFailed'));
    },
  });

  const updateModel = useMutation({
    mutationFn: (model: string) => api.setAssistantModel(model, space),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: SETTINGS_PREFIX_KEY }),
    onError: (err) => showToast(errorText(err, 'assistant.settings.modelSaveFailed')),
  });

  const busy = saveKey.isPending || checkKey.isPending || forgetKey.isPending || updateModel.isPending;

  return (
    <Modal title={t('assistant.settings.title')} onClose={onClose}>
      {settings.isLoading ? (
        <p className="text-sm text-muted">{t('ui.loading')}</p>
      ) : data && data.runtime !== 'cursor' ? (
        <RuntimeSummary settings={data} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <span className="text-muted dark:text-muted">{t('assistant.settings.source')}</span>
              <p className="font-medium text-foreground dark:text-foreground">{t(`assistant.settings.sources.${current?.apiKeySource ?? 'none'}`)}</p>
            </div>
            {current?.apiKeyName && (
              <div>
                <span className="text-muted dark:text-muted">{t('assistant.settings.keyName')}</span>
                <p className="font-medium text-foreground dark:text-foreground">{current.apiKeyName}</p>
              </div>
            )}
          </div>

          {current?.apiKeyConfigured && (
            <p className="flex items-center gap-1.5 text-sm text-success dark:text-success">
              <CheckCircle2 size={14} />
              {t('assistant.settings.connected')}
            </p>
          )}

          {current && !current.runtimeAvailable && (
            <div role="alert" className="rounded-lg border border-warning bg-warning-muted p-2.5 text-sm text-warning dark:border-warning dark:bg-warning-muted dark:text-warning">
              {t('assistant.settings.runtimeUnavailable')}
            </div>
          )}
          {current && !current.encryptionAvailable && !personalDisabled && (
            <div role="alert" className="rounded-lg border border-warning bg-warning-muted p-2.5 text-sm text-warning dark:border-warning dark:bg-warning-muted dark:text-warning">
              {t('assistant.settings.encryptionUnavailable')}
            </div>
          )}

          {personalDisabled ? (
            <>
              <p className="rounded-lg border border-border bg-surface-muted p-2.5 text-sm text-foreground dark:border-border dark:bg-surface-muted dark:text-foreground">
                {t('assistant.settings.personalDisabled')}
              </p>
              {/* Not reachable with the current server (a personal key is skipped under this policy and never reported as the source), kept so a stale personal key can still be forgotten. */}
              {current?.apiKeySource === 'personal' && (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm text-warning dark:text-warning">{t('assistant.settings.personalIgnored')}</p>
                  <button
                    type="button"
                    onClick={() => setConfirmingForget(true)}
                    disabled={busy}
                    className="rounded-md border border-border px-3 py-1.5 text-sm text-danger hover:bg-danger-muted disabled:opacity-50 dark:border-border dark:text-danger dark:hover:bg-danger-muted"
                  >
                    {t('assistant.settings.disconnect')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <LabeledInput
                  label={t('assistant.settings.keyLabel')}
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={t('assistant.settings.keyPlaceholder')}
                  disabled={busy || !current?.runtimeAvailable || !current?.encryptionAvailable}
                />
                <p className="mt-1 text-xs text-muted">{t('assistant.settings.keyHint')}</p>
                {sharedInUse && <p className="mt-1 text-xs text-muted">{t('assistant.settings.sharedInUse')}</p>}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => saveKey.mutate(apiKey.trim())}
                  disabled={!apiKey.trim() || busy || !current?.runtimeAvailable || !current?.encryptionAvailable}
                  className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
                >
                  {saveKey.isPending ? <Spinner size="sm" /> : <KeyRound size={14} />}
                  {t('assistant.settings.save')}
                </button>
                {current?.apiKeyConfigured && (
                  <button
                    type="button"
                    onClick={() => checkKey.mutate()}
                    disabled={busy || !current.runtimeAvailable}
                    className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-muted disabled:opacity-50 dark:border-border dark:hover:bg-surface-muted"
                  >
                    {checkKey.isPending ? <Spinner size="sm" /> : t('assistant.settings.check')}
                  </button>
                )}
                {current?.apiKeySource === 'personal' && (
                  <button
                    type="button"
                    onClick={() => setConfirmingForget(true)}
                    disabled={busy}
                    className="rounded-md border border-border px-3 py-1.5 text-sm text-danger hover:bg-danger-muted disabled:opacity-50 dark:border-border dark:text-danger dark:hover:bg-danger-muted"
                  >
                    {t('assistant.settings.disconnect')}
                  </button>
                )}
              </div>
            </>
          )}

          <div>
            <span className="text-sm text-muted dark:text-muted">{t('assistant.settings.model')}</span>
            <Select className="mt-1 w-full"
              aria-label={t('assistant.settings.model')}
              value={current?.model ?? 'auto'}
              disabled={busy || models.isLoading || !current?.apiKeyConfigured}
              onChange={(event) => updateModel.mutate(event.target.value)}
            >
              {(models.data?.items ?? [{ id: 'auto', label: t('assistant.settings.autoModel'), description: null }]).map((model) => (
                <option key={model.id} value={model.id}>
                  {model.id === 'auto' ? t('assistant.settings.autoModel') : model.label}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted">{t('assistant.settings.modelHint')}</p>
            {models.data?.error && (
              <p className="mt-1 text-xs text-danger dark:text-danger">{t('assistant.settings.modelsFailed')}: {models.data.error}</p>
            )}
          </div>
        </div>
      )}

      {confirmingForget && (
        <ConfirmDialog
          title={t('assistant.settings.disconnect')}
          destructive
          confirmLabel={t('assistant.settings.disconnect')}
          busy={forgetKey.isPending}
          onCancel={() => setConfirmingForget(false)}
          onConfirm={() => forgetKey.mutate()}
        >
          {t('assistant.settings.forgetConfirmBody')}
        </ConfirmDialog>
      )}
    </Modal>
  );
}
