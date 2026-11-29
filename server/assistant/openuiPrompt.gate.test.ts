// G16 of e2e/assistant-openui/FAILURE-LIST.md (ADR 0048): the prompt teaches the
// interactive answer format only to a signed-in run with ASSISTANT_INTERACTIVE_ANSWERS on.
// Written from the contract alone. The module is imported fresh for every case, so the
// result does not depend on whether the setting is read at import or at call time.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssistantRunMode } from '../../shared/contracts.js';
import { OPENUI_COMPONENTS } from '../../shared/assistantOpenui.js';

const SECTION = '## Interactive answers';

const signedIn = {
  systemPrompt: 'You are the example assistant.',
  sotaiContext: 'Example product reference.',
  runtimeContext: '- Space: example',
  agentRules: '',
  publicSiteNotice: '',
};

async function sectionsFor(setting: string | undefined, publicSite: boolean, runMode: AssistantRunMode) {
  vi.resetModules();

  if (setting === undefined) delete process.env.ASSISTANT_INTERACTIVE_ANSWERS;
  else vi.stubEnv('ASSISTANT_INTERACTIVE_ANSWERS', setting);
  const { assistantPromptSections, publicSiteNoticeMarkdown } = await import('./context.js');

  const context = publicSite
    ? { ...signedIn, publicSiteNotice: publicSiteNoticeMarkdown('Example site', 'example-site') }
    : signedIn;

  return assistantPromptSections(context as Parameters<typeof assistantPromptSections>[0], runMode)
    .filter(section => section.text.startsWith(SECTION));
}

const saved = process.env.ASSISTANT_INTERACTIVE_ANSWERS;

afterEach(() => {
  vi.unstubAllEnvs();

  if (saved === undefined) delete process.env.ASSISTANT_INTERACTIVE_ANSWERS;
  else process.env.ASSISTANT_INTERACTIVE_ANSWERS = saved;
});

describe('G16 the interactive answers prompt section', () => {
  for (const runMode of ['ask', 'agent'] as const) {
    for (const on of ['1', 'true']) {
      it(`G16 is present once for a signed-in ${runMode} run with ASSISTANT_INTERACTIVE_ANSWERS=${on}, and lists the catalogue`, async () => {
        const sections = await sectionsFor(on, false, runMode);
        expect(sections).toHaveLength(1);

        for (const name of OPENUI_COMPONENTS) expect(sections[0].text, `component ${name}`).toContain(name);
        expect(sections[0].text).toContain('openui');
      });
      it(`G16 is absent for a public-site ${runMode} run even with ASSISTANT_INTERACTIVE_ANSWERS=${on}`, async () => {
        expect(await sectionsFor(on, true, runMode)).toEqual([]);
      });
    }

    for (const off of [undefined, '']) {
      it(`G16 is absent for a signed-in ${runMode} run when ASSISTANT_INTERACTIVE_ANSWERS is ${off === undefined ? 'unset' : 'empty'}`, async () => {
        expect(await sectionsFor(off, false, runMode)).toEqual([]);
      });
    }
  }

  it('G16 no section of any other heading teaches the format when the setting is off', async () => {
    vi.resetModules();
    delete process.env.ASSISTANT_INTERACTIVE_ANSWERS;
    const { assistantPromptSections } = await import('./context.js');
    const text = assistantPromptSections(signedIn, 'ask').map(section => section.text).join('\n');
    expect(text).not.toContain('```openui');
  });
});
