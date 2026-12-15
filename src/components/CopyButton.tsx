import { useState } from 'react'

// Copies text to the clipboard and says so. When the browser refuses (an old browser, or a page
// not allowed to), it shows the text to copy by hand instead of failing quietly (rule 10).
export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch (caught) {
      console.error('Copying to the clipboard failed', caught)
      setState('failed')
    }
  }

  return (
    <>
      <button type="button" className="secondary" onClick={onCopy}>
        {state === 'copied' ? 'Copied' : label}
      </button>
      {state === 'failed' && (
        <span className="stack">
          <span role="alert">Could not copy. Select the text below and copy it yourself.</span>
          <textarea readOnly rows={6} value={text} onFocus={(event) => event.currentTarget.select()} />
        </span>
      )}
    </>
  )
}
