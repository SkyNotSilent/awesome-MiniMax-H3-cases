import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { copy, type Language } from './i18n'
import type { TutorialGuide } from './types'

function readSteps(key: string, count: number) {
  try {
    const saved = window.localStorage.getItem(key)
    if (saved && saved.length === count && /^[01]+$/.test(saved)) {
      return Array.from(saved, flag => flag === '1')
    }
  } catch {
    // The checklist also works when the browser blocks storage.
  }
  return Array<boolean>(count).fill(false)
}

export default function TutorialSteps({ tutorial, language }: { tutorial: TutorialGuide; language: Language }) {
  const zh = language === 'zh'
  const steps = tutorial.steps[language]
  const key = `minimax-h3-steps-v1:${tutorial.id}:${tutorial.verifiedAt}`
  const [checked, setChecked] = useState(() => readSteps(key, steps.length))
  const completed = checked.filter(Boolean).length
  const next = checked.indexOf(false)

  function update(values: boolean[]) {
    setChecked(values)
    try {
      if (values.some(Boolean)) window.localStorage.setItem(key, values.map(Number).join(''))
      else window.localStorage.removeItem(key)
    } catch {
      // Keep using this page's state when saving is unavailable.
    }
  }

  return (
    <section className="tutorial-detail-steps">
      <h2>{copy[language].tutorials.steps}</h2>
      <div className="tutorial-progress">
        <span aria-live="polite">{zh ? `已完成 ${completed} / ${steps.length} 步` : `${completed} / ${steps.length} steps complete`}</span>
        {completed > 0 && next >= 0 && <a href={`#step-${next + 1}`}>{zh ? `继续第 ${next + 1} 步` : `Resume at step ${next + 1}`}</a>}
        <button type="button" disabled={!completed} onClick={() => update(checked.map(() => false))}>
          <RotateCcw size={14} /> {zh ? '重置进度' : 'Reset progress'}
        </button>
        <progress value={completed} max={steps.length} aria-label={zh ? '学习进度' : 'Progress'} />
      </div>
      <ol>
        {steps.map((item, index) => (
          <li id={`step-${index + 1}`} key={index}>
            <label>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <input
                type="checkbox"
                checked={checked[index]}
                aria-label={zh ? `完成第 ${index + 1} 步` : `Complete step ${index + 1}`}
                aria-describedby={`step-text-${index + 1}`}
                onChange={() => update(checked.map((done, i) => i === index ? !done : done))}
              />
            </label>
            <p id={`step-text-${index + 1}`}>{item}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
