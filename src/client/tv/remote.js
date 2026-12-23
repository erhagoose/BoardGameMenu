import { useEffect } from 'react'

// In TV mode the d-pad walks the form, with one focus stop per player's score.
export function useScoreRemote({ enabled, back, setup, finished, round, dialog, hasTimer, results }) {
  useEffect(() => {
    if (!enabled) return
    const root = document.querySelector('.remote-score')
    const modal = root.querySelector('dialog')
    const panel = modal || root
    const focus = (selector) => panel.querySelector(selector)?.focus()
    if (modal) focus('.adjust-score input, .actions button.outline, [data-focus]')
    else if (setup) focus('button[type=submit]')
    else if (finished) focus('[data-results-focus]')
    else if (
      !root.contains(document.activeElement) ||
      document.activeElement.matches(
        '.score-buttons .primary, .score-banner button, button[type=submit]',
      )
    ) {
      focus(
        hasTimer && document.activeElement === document.body
          ? '.turn-actions .primary'
          : '.score-entry input',
      )
    }
  }, [enabled, setup, finished, round, dialog, hasTimer, results])
  useEffect(() => {
    if (!enabled) return
    function key(e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const root = document.querySelector('.remote-score')
      const panel =
        document.activeElement.closest('dialog[open]') || root.querySelector('dialog[open]') || root
      const current = document.activeElement
      const score = current.matches('.adjust-score input')
      if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'BrowserBack') {
        if (e.key === 'Backspace' && current.matches('input:not([readonly]),textarea')) return
        e.preventDefault()
        if (panel !== root) panel.querySelector('.dialog-head button').click()
        else back()
        return
      }
      if (e.key === 'Enter' && score) {
        e.preventDefault()
        panel.querySelector('.score-buttons .primary,.actions .primary')?.focus()
        return
      }
      if (e.key === 'Enter' && current.matches('input[type=checkbox]')) {
        e.preventDefault()
        current.click()
        return
      }
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
      if (!step) return
      const horizontal = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
      if (horizontal && score) {
        e.preventDefault()
        const button = step === 1 ? current.nextElementSibling : current.previousElementSibling
        button.click()
        return
      }
      if (horizontal && current.matches('select')) {
        e.preventDefault()
        const n = current.selectedIndex + step
        if (current.options[n]) {
          current.selectedIndex = n
          current.dispatchEvent(new Event('change', { bubbles: true }))
        }
        return
      }
      if (horizontal && current.matches('input:not([type=checkbox]),textarea')) return
      e.preventDefault()
      const controls = Array.from(panel.querySelectorAll('button,input,select,textarea,summary')).filter(
        (el) =>
          !el.disabled && el.getClientRects().length && !el.matches('.adjust-score button,.flip-sign'),
      )
      const pos = controls.indexOf(current)
      controls[(pos < 0 ? 0 : pos + step + controls.length) % controls.length]?.focus()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [enabled, back])
}
