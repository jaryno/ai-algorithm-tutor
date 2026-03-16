import { test, expect } from '@playwright/test'

async function setInput(page, value: string) {
  const input = page.getByLabel('Input array:')
  await input.click()
  await input.fill(value)
}

async function clickRun(page) {
  await page.getByRole('button', { name: 'Run' }).click()
  await expect(page.locator('strong')).toContainText('OK (instrumented)')
}

async function goToLastStep(page) {
  const range = page.getByTestId('step-range')
  // Try keyboard jump if focusable
  await range.focus().catch(() => {})
  await range.press('End').catch(() => {})
  // Fallback: increment by clicking Next until disabled
  const nextBtn = page.getByTestId('btn-next')
  for (let i = 0; i < 2000; i++) {
    const disabled = await nextBtn.isDisabled()
    if (disabled) break
    await nextBtn.click()
  }
}

async function readBars(page): Promise<number[]> {
  const bars = page.locator('[data-testid="array-bar"]')
  const count = await bars.count()
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const txt = (await bars.nth(i).innerText()).trim()
    const n = Number(txt)
    if (Number.isFinite(n)) out.push(n)
  }
  return out
}

function isSorted(a: number[]) {
  for (let i = 1; i < a.length; i++) if (a[i - 1] > a[i]) return false
  return true
}

test.describe('Algorithm visualizer (instrumented JS)', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.goto(baseURL || 'http://localhost:3000/')
  })

  test('Bubble sort — golden result and early captions snapshot', async ({ page }) => {
    // Use default Bubble code in the editor, only set input
    await setInput(page, '5,3,8,1')
    await clickRun(page)

    // Snapshot a handful of captions by stepping a few times
    const captions: string[] = []
    for (let i = 0; i < 10; i++) {
      const capEl = page.locator('main').locator('text=/^(Compared|Swapped|Set|Pointer|OK|Instrumented)/').first()
      const txt = await capEl.textContent().catch(() => '')
      if (txt) captions.push(txt.trim())
      const nextBtn = page.getByTestId('btn-next')
      const disabled = await nextBtn.isDisabled()
      if (disabled) break
      await nextBtn.click()
    }
    expect(captions.join('\n')).toMatchSnapshot('bubble_early_captions.txt')

    // Jump to last step and verify bars sorted
    await goToLastStep(page)
    const arr = await readBars(page)
    expect(arr.length).toBeGreaterThan(0)
    expect(isSorted(arr)).toBeTruthy()
  })
})
