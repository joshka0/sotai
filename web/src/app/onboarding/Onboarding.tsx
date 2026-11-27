import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Brand } from '../../theme/Brand';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { useApiErrorText } from '../errorText';
import '../i18n/register';
import { RadioGroup } from '../ui/RadioGroup';

const choices = ['import', 'blank', 'starter'] as const;

type Choice = typeof choices[number];

const button = 'rounded-md border border-border px-4 py-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50';

export function Onboarding() {
  const { t } = useTranslation('app');
  const { logout, loggingOut } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorText = useApiErrorText();
  const [choice, setChoice] = useState<Choice>('import');
  const [panel, setPanel] = useState<Choice | null>(null);
  const [name, setName] = useState(t('onboarding.spaceNameDefault'));
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  useEffect(() => { heading.current?.focus(); }, [panel]);

  const create = useMutation({
    mutationFn: () => api.createSpace({ name: name.trim(), ...(panel === 'starter' ? { template: 'starter' as const } : {}) }),
    onSuccess: async space => {
      await client.invalidateQueries({ queryKey: ['spaces'] });
      navigate(`/s/${space.slug}`, { replace: true });
    },
    onSettled: () => { submitting.current = false; },
  });

  const startImport = useMutation({
    mutationFn: async () => {
      let job = await api.startConfluenceImport({ pageUrl: url, auth: { kind: 'pat', token }, includeChildren: true, targetPath: '' });
      setToken('');

      while (job.status === 'queued' || job.status === 'running') {
        await new Promise(resolve => setTimeout(resolve, 700));
        job = await api.getImportJob(job.id);
      }

      return job;
    },
    onSuccess: job => {
      void client.invalidateQueries({ queryKey: ['spaces'] });
      navigate(`/import/${job.id}`, { replace: true });
    },
    onSettled: () => { submitting.current = false; },
  });

  const busy = create.isPending || startImport.isPending;

  return <main data-testid="start-screen" className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
    <div className="w-full max-w-xl space-y-6">
      <Brand />
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">{panel ? t(`onboarding.choice.${panel}`) : t('onboarding.title')}</h1>
      {panel === null ? <>
        <RadioGroup variant="card" aria-label={t('onboarding.title')} value={choice} onChange={setChoice}
          options={choices.map(value => ({ value, label: t(`onboarding.choice.${value}`) }))} />
        <button className={`${button} bg-accent text-accent-foreground`} onClick={() => setPanel(choice)}>{t('onboarding.continue')}</button>
      </> : <form className="space-y-4" onSubmit={event => {
        event.preventDefault();

        if (submitting.current) return;
        submitting.current = true;

        if (panel === 'import') startImport.mutate(); else create.mutate();
      }}>
        {panel === 'import' ? <>
          <label className="block">{t('onboarding.pageUrl')}<input type="url" required value={url} onChange={e => setUrl(e.target.value)} className="mt-1 block w-full rounded border border-border bg-surface p-2" /></label>
          <label className="block">{t('onboarding.token')}<input type="password" role="textbox" required autoComplete="off" value={token} onChange={e => setToken(e.target.value)} className="mt-1 block w-full rounded border border-border bg-surface p-2" /></label>
        </> : <>
          <label className="block">{t('onboarding.spaceName')}<input required value={name} onChange={e => setName(e.target.value)} className="mt-1 block w-full rounded border border-border bg-surface p-2" /></label>
          {panel === 'starter' && <ul data-testid="template-preview" className="list-inside list-disc space-y-2">{['home', 'work', 'runbooks', 'meeting'].map(item => <li key={item}>{t(`onboarding.template.${item}`)}</li>)}</ul>}
        </>}
        {(create.error || startImport.error) && <p role="alert" className="text-danger">{errorText(create.error ?? startImport.error)}</p>}
        {busy && <p role="status">{t('onboarding.working')}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className={button} disabled={busy} onClick={() => setPanel(null)}>{t('onboarding.back')}</button>
          <button className={`${button} bg-accent text-accent-foreground`} disabled={busy || (panel !== 'import' && !name.trim())}>{panel === 'import' ? t('onboarding.startImport') : t('onboarding.createSpace')}</button>
        </div>
      </form>}
      <button className={`${button} block w-fit`} disabled={busy || loggingOut} onClick={logout}>{t('auth.userMenu.signOut')}</button>
    </div>
  </main>;
}
