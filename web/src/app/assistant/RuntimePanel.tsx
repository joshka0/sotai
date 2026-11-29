import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BEDROCK_MODELS, type AssistantRuntime, type AssistantRuntimePolicy, type BedrockModelId } from '@shared/contracts';
import { ApiError } from '../api';
import { useApiErrorText } from '../errorText';
import { useToast } from '../ui/Toast';
import { RUNTIME_KEY, runtimeApi } from './runtimeApi';
import { SharedKeyPanel } from './SharedKeyPanel';
import '../i18n/register';
import { Select } from '../ui/Select';
import { RadioGroup } from '../ui/RadioGroup';

const RUNTIMES: AssistantRuntime[] = ['off', 'cursor', 'bedrock'];

/**
 * The instance assistant runtime (instance admins, /admin/assistant): Off,
 * Cursor or Amazon Bedrock, and the Bedrock model. The Cursor shared key and
 * the personal-key policy show only while Cursor is the saved runtime.
 */
export function RuntimePanel() {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const policy = useQuery({ queryKey: RUNTIME_KEY, queryFn: runtimeApi.get });
  const [runtime, setRuntime] = useState<AssistantRuntime>('off');
  const [model, setModel] = useState<BedrockModelId>(BEDROCK_MODELS[0].id);

  useEffect(() => {
    if (!policy.data) return;
    setRuntime(policy.data.runtime);

    if (policy.data.runtime === 'bedrock') setModel(policy.data.bedrockModelId);
  }, [policy.data]);

  const save = useMutation({
    mutationFn: () => runtimeApi.save(runtime === 'bedrock' ? { runtime, bedrockModelId: model } : { runtime }),
    onSuccess: (saved: AssistantRuntimePolicy) => {
      queryClient.setQueryData(RUNTIME_KEY, saved);
      void queryClient.invalidateQueries({ queryKey: ['assistant'] });
      showToast(t('assistant.runtime.saved'), 'info');
    },
    onError: (err) => {
      void queryClient.invalidateQueries({ queryKey: ['assistant'] });
      showToast(err instanceof ApiError && err.status === 503 ? t('assistant.runtime.shutdownIncomplete') : errorText(err, 'assistant.runtime.saveFailed'));
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();

    if (!save.isPending) save.mutate();
  }

  if (policy.isLoading) return <p className="text-sm text-muted">{t('ui.loading')}</p>;

  if (policy.isError || !policy.data) {
    return (
      <p role="alert" className="text-sm text-danger dark:text-danger">
        {errorText(policy.error, 'assistant.runtime.loadFailed')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <RadioGroup
          label={t('assistant.runtime.legend')}
          value={runtime}
          onChange={setRuntime}
          options={RUNTIMES.map((option) => ({ value: option, label: t(`assistant.runtime.${option}`) }))}
        />
        {runtime === 'bedrock' && (
          <label className="flex max-w-xs flex-col gap-1 text-sm text-foreground dark:text-foreground">
            {t('assistant.runtime.model')}
            <Select className="w-full"
              value={model}
              onChange={(event) => setModel(event.target.value as BedrockModelId)}
            >
              {BEDROCK_MODELS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
        )}
        <div>
          <button
            type="submit"
            disabled={save.isPending}
            className="rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
          >
            {t('assistant.runtime.save')}
          </button>
        </div>
      </form>
      {policy.data.runtime === 'cursor' && <SharedKeyPanel scope="instance" />}
    </div>
  );
}
