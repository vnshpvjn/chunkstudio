import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FAQ_ITEMS } from '../data/presetsAndSamples';

const WORKFLOW_STEPS = [
  {
    number: '01.',
    title: 'Add text',
    body: 'Paste directly or drop a .txt, .md, .srt, .py, or .ts file into the editor.',
  },
  {
    number: '02.',
    title: 'Choose rule',
    body: 'Pick a boundary rule and set your target limit in characters or UTF-8 bytes.',
  },
  {
    number: '03.',
    title: 'Verify & copy',
    body: 'Confirm zero lost characters, then step through each part with Copy next.',
  },
];

const USE_CASES = [
  {
    title: 'AI chats',
    body: 'Fit long code, logs, and drafts into ChatGPT, Claude, or Gemini without cutting functions.',
  },
  {
    title: 'Speech & TTS',
    body: 'Split at sentence endings and UTF-8 byte caps for clean narration across languages.',
  },
  {
    title: 'Course scripts',
    body: 'Divide lessons at headings or markers so each section stays self-contained.',
  },
  {
    title: 'Manuscripts',
    body: 'Batch drafts by paragraph while preserving every blank line and indent.',
  },
];

interface GuideAndFaqProps {
  compact?: boolean;
}

export function GuideAndFaq({ compact = false }: GuideAndFaqProps = {}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div
      className={
        compact
          ? 'mx-auto max-w-3xl space-y-10 pt-1 pb-8'
          : 'mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-10 pb-24'
      }
    >
      {/* How It Works */}
      <section
        id="how-it-works"
        className={
          compact
            ? 'scroll-mt-20 pt-1'
            : 'scroll-mt-24 border-t border-[#D6D6D6] dark:border-[#262626] py-16 lg:py-20'
        }
      >
        <div className={compact ? 'max-w-xl mb-6' : 'max-w-2xl mb-12'}>
          <h2
            className={`${
              compact ? 'text-[22px] leading-tight' : 'text-[26px] sm:text-[30px]'
            } font-semibold tracking-tight text-[#141414] dark:text-[#F0F0F0] [text-wrap:balance]`}
          >
            How it works
          </h2>
          <p className={`mt-2 ${compact ? 'text-[14.5px]' : 'text-[14px]'} leading-[1.65] text-[#5F5F5F] dark:text-[#9A9A9A]`}>
            Slices straight from your original text—no rewriting, no trimmed whitespace, no lost
            characters.
          </p>
        </div>

        <div className={compact ? 'grid gap-7 sm:grid-cols-3 sm:gap-8' : 'grid gap-10 md:grid-cols-3'}>
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.number} className="space-y-2">
              <h3 className="text-[15.5px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
                <span className="font-mono text-xs text-[#808080] dark:text-[#707070] mr-2 tabular-nums">
                  {step.number}
                </span>
                {step.title}
              </h3>
              <p className={`${compact ? 'text-[14px]' : 'text-[13.5px]'} leading-[1.65] text-[#555555] dark:text-[#9A9A9A]`}>
                {step.body}
              </p>
            </div>
          ))}
        </div>

        <div
          className={`${
            compact ? 'mt-10 pt-9 gap-x-8 gap-y-6' : 'mt-14 pt-12 gap-x-10 gap-y-8'
          } grid border-t border-[#DCDCDC] dark:border-[#242424] sm:grid-cols-2 lg:grid-cols-4`}
        >
          {USE_CASES.map((item) => (
            <div key={item.title} className="space-y-1.5">
              <h3 className="text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
                {item.title}
              </h3>
              <p className={`${compact ? 'text-[14px]' : 'text-[13.5px]'} leading-[1.65] text-[#555555] dark:text-[#9A9A9A]`}>
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section
        id="faq"
        className={
          compact
            ? 'scroll-mt-20 border-t border-[#D6D6D6] dark:border-[#262626] pt-10'
            : 'scroll-mt-24 border-t border-[#D6D6D6] dark:border-[#262626] pt-16 lg:pt-20'
        }
      >
        <div className={compact ? 'grid gap-7' : 'grid gap-10 lg:grid-cols-12'}>
          <div className={compact ? 'space-y-2' : 'lg:col-span-4 space-y-3'}>
            <h2
              className={`${
                compact ? 'text-[22px] leading-tight' : 'text-[26px] sm:text-[30px]'
              } font-semibold tracking-tight text-[#141619] dark:text-[#F2F4F6] [text-wrap:balance]`}
            >
              FAQ
            </h2>
            <p className="text-[14.5px] leading-[1.6] text-[#5F656D] dark:text-[#9299A3]">
              Limits, checksums, formatting, and privacy.
            </p>
          </div>

          <div className={`lg:col-span-8 divide-y ${compact ? 'divide-black/[0.06] border-y border-black/[0.06] dark:divide-white/[0.07] dark:border-white/[0.07]' : 'divide-[#D6D6D6] border-y border-[#D6D6D6] dark:divide-[#262626] dark:border-[#262626]'}`}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex min-h-[58px] w-full items-center justify-between gap-4 py-4 text-left text-[15px] font-medium leading-snug tracking-[-0.008em] text-[#17191C] transition-colors active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1C1E21]/25 dark:text-[#ECEFF2] dark:focus-visible:ring-white/25"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`h-[18px] w-[18px] shrink-0 text-[#7A8089] transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-6 text-[14px] leading-[1.68] text-[#5F656D] dark:text-[#98A0AA] max-w-[66ch]">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
