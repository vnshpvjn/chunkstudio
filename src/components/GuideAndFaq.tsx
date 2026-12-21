import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FAQ_ITEMS } from '../data/presetsAndSamples';

const WORKFLOW_STEPS = [
  {
    number: '01.',
    title: 'Add text or sheet',
    body: 'Paste text, drop a .txt, .md, .srt, or code file—or open Sheet for .xlsx, .xls, .ods, .csv, and tables.',
  },
  {
    number: '02.',
    title: 'Choose rule',
    body: 'Pick a boundary rule, mixed strategy, size limit, or row/column split while keeping headers intact.',
  },
  {
    number: '03.',
    title: 'Verify & export',
    body: 'Confirm zero lost characters or rows, then step through with Copy next or download all parts.',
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
    title: 'Sheets & CSV',
    body: 'Break Excel workbooks, CSVs, and tables by rows, column value, or sheet with repeating headers.',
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
          : 'mx-auto max-w-[1360px] px-5 pb-24 sm:px-8 lg:px-10'
      }
    >
      {/* How It Works */}
      <section
        id="how-it-works"
        className={
          compact
            ? 'scroll-mt-20 pt-1'
            : 'scroll-mt-24 border-t border-black/[0.06] py-16 dark:border-white/[0.07] lg:py-20'
        }
      >
        <div className={compact ? 'mb-6 max-w-xl' : 'mb-12 max-w-2xl'}>
          <h2
            className={`${
              compact ? 'text-[22px] leading-tight' : 'text-[26px] sm:text-[30px]'
            } font-semibold tracking-[-0.02em] text-[#141619] [text-wrap:balance] dark:text-[#F2F4F6]`}
          >
            How it works
          </h2>
          <p className="mt-2 text-[14.5px] leading-[1.65] text-[#5F656D] dark:text-[#9299A3]">
            Slices straight from your original text—no rewriting, no trimmed whitespace, no lost
            characters.
          </p>
        </div>

        <div className={compact ? 'grid gap-7 sm:grid-cols-3 sm:gap-8' : 'grid gap-10 md:grid-cols-3'}>
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.number} className="space-y-2">
              <h3 className="text-[15.5px] font-semibold tracking-[-0.012em] text-[#141619] dark:text-[#F0F2F5]">
                <span className="mr-2 font-mono text-[12px] text-[#858C96] tabular-nums dark:text-[#6B727C]">
                  {step.number}
                </span>
                {step.title}
              </h3>
              <p className="text-[13.5px] leading-[1.68] text-[#5F656D] dark:text-[#9299A3]">
                {step.body}
              </p>
            </div>
          ))}
        </div>

        <div
          className={`${
            compact ? 'mt-10 gap-x-8 gap-y-6 pt-9' : 'mt-14 gap-x-10 gap-y-8 pt-12'
          } grid border-t border-black/[0.06] sm:grid-cols-2 lg:grid-cols-4 dark:border-white/[0.07]`}
        >
          {USE_CASES.map((item) => (
            <div key={item.title} className="space-y-1.5">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#141619] dark:text-[#F0F2F5]">
                {item.title}
              </h3>
              <p className="text-[13.5px] leading-[1.65] text-[#5F656D] dark:text-[#9299A3]">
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
            ? 'scroll-mt-20 border-t border-black/[0.06] pt-10 dark:border-white/[0.07]'
            : 'scroll-mt-24 border-t border-black/[0.06] pt-16 dark:border-white/[0.07] lg:pt-20'
        }
      >
        <div className={compact ? 'grid gap-7' : 'grid gap-10 lg:grid-cols-12'}>
          <div className={compact ? 'space-y-2' : 'space-y-3 lg:col-span-4'}>
            <h2
              className={`${
                compact ? 'text-[22px] leading-tight' : 'text-[26px] sm:text-[30px]'
              } font-semibold tracking-[-0.02em] text-[#141619] [text-wrap:balance] dark:text-[#F2F4F6]`}
            >
              FAQ
            </h2>
            <p className="text-[14.5px] leading-[1.6] text-[#5F656D] dark:text-[#9299A3]">
              Limits, checksums, formatting, and privacy.
            </p>
          </div>

          <div className="overflow-hidden rounded-[20px] bg-[#FAFAFA] ring-1 ring-black/[0.055] divide-y divide-black/[0.055] lg:col-span-8 dark:bg-[#17191C] dark:ring-white/[0.07] dark:divide-white/[0.06]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-[14.5px] font-medium leading-snug tracking-[-0.008em] text-[#181A1D] transition-colors hover:bg-black/[0.02] active:bg-black/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#181A1D]/25 dark:text-[#ECEFF2] dark:hover:bg-white/[0.02] dark:active:bg-white/[0.04] dark:focus-visible:ring-white/25"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`h-[17px] w-[17px] shrink-0 text-[#7A8089] transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[#181A1D] dark:text-[#F2F4F6]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="max-w-[66ch] px-5 pb-5 pr-8 text-[13.5px] leading-[1.68] text-[#5F656D] dark:text-[#98A0AA]">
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
