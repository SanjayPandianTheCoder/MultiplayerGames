import { test, expect, type Browser, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const MOBILE_VIEWPORT = { width: 390, height: 844 }
const USERNAME_LENGTH = 12
const ROOM_URL = /room\/[0-9A-F]{6}$/

async function register(page: Page): Promise<string> {
  const name = 'p' + randomUUID().replaceAll('-', '').slice(0, USERNAME_LENGTH)
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Username', { exact: true }).fill(name)
  await page.getByLabel('Email', { exact: true }).fill(`${name}@example.test`)
  await page.getByLabel('Password', { exact: true }).fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/$/)
  return name
}

async function twoPlayers(browser: Browser, guestViewport?: { width: number; height: number }) {
  const hostContext = await browser.newContext()
  const guestContext = await browser.newContext(guestViewport ? { viewport: guestViewport } : {})
  const host = await hostContext.newPage()
  const guest = await guestContext.newPage()
  await Promise.all([register(host), register(guest)])
  const close = async () => {
    await hostContext.close()
    await guestContext.close()
  }
  return { host, guest, close }
}

/** Host opens a private room for the game; guest joins by code; both ready up; host starts. */
async function startPrivateMatch(host: Page, guest: Page, game: string): Promise<string> {
  await host.goto(`/games/${game}`)
  await host.getByRole('button', { name: 'Private room', exact: true }).click()
  await expect(host).toHaveURL(ROOM_URL)
  const code = host.url().split('/').pop() ?? ''
  await guest.goto(`/lobby?code=${code}`)
  await guest.getByRole('button', { name: 'Join room', exact: true }).click()
  await expect(guest).toHaveURL(new RegExp(code + '$'))
  await guest.getByRole('button', { name: 'Ready up' }).click()
  await host.getByRole('button', { name: 'Ready up' }).click()
  await host.getByRole('button', { name: 'Start game' }).click()
  return code
}

test('desktop and mobile complete a private Tic Tac Toe match, reconnect and rematch', async ({
  browser,
}) => {
  const { host, guest, close } = await twoPlayers(browser, MOBILE_VIEWPORT)
  await expect(guest.getByRole('navigation', { name: 'Main navigation' }).getByText('Games')).toBeVisible()
  await startPrivateMatch(host, guest, 'tic-tac-toe')

  const cell = (page: Page, n: number) => page.getByRole('button', { name: `Cell ${n}`, exact: true })
  await cell(host, 1).click()
  await guest.reload()
  await cell(guest, 4).click()
  await cell(host, 2).click()
  await cell(guest, 5).click()
  await cell(host, 3).click()
  await expect(host.getByRole('heading', { name: 'Victory!' })).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Defeat' })).toBeVisible()

  await host.getByRole('button', { name: 'Request rematch' }).click()
  await guest.getByRole('button', { name: /^(Request|Accept) rematch$/ }).click()
  await expect(cell(host, 1)).toBeEnabled()

  await host.goto('/history')
  await expect(host.getByRole('article', { name: 'Tic Tac Toe Victory' }).first()).toBeVisible()
  await close()
})

test('Scribble.IO shares drawings across desktop and mobile and rotates artists', async ({ browser }) => {
  const { host, guest, close } = await twoPlayers(browser, MOBILE_VIEWPORT)
  try {
    await startPrivateMatch(host, guest, 'scribble-io')
    const choice = host.getByRole('group', { name: 'Word choices' }).getByRole('button').first()
    const word = await choice.innerText()
    await expect(guest.getByRole('button', { name: word, exact: true })).toHaveCount(0)
    await choice.click()

    const canvas = host.getByRole('img', { name: /Drawing canvas/ })
    await expect(canvas).toHaveClass(/editable/)
    await canvas.scrollIntoViewIfNeeded()
    const bounds = (await canvas.boundingBox())!
    await host.mouse.move(bounds.x + 40, bounds.y + 40)
    await host.mouse.down()
    await host.mouse.move(bounds.x + 125, bounds.y + 90, { steps: 8 })
    await host.mouse.up()
    const remoteCanvas = guest.getByRole('img', { name: 'Drawing canvas', exact: true })
    await expect(remoteCanvas.locator('polyline')).toHaveCount(1)
    await guest.reload()
    await expect(remoteCanvas.locator('polyline')).toHaveCount(1)

    await host.getByRole('button', { name: 'Undo' }).click()
    await expect(remoteCanvas.locator('polyline')).toHaveCount(0)
    await guest.getByRole('textbox', { name: 'Your guess' }).fill(word.toUpperCase())
    await guest.getByRole('button', { name: 'Guess', exact: true }).click()
    await expect(guest.getByRole('heading', { name: 'The word was' })).toBeVisible()
    await expect(guest.getByRole('list', { name: 'Guesses' })).toContainText('guessed correctly (+100)')
    await expect(guest.getByRole('heading', { name: 'Pick a word' })).toBeVisible({ timeout: 10_000 })
    await expect(host.getByText('Turn 2 of 2')).toBeVisible()

    const nextChoice = guest.getByRole('group', { name: 'Word choices' }).getByRole('button').first()
    const nextWord = await nextChoice.innerText()
    await expect(nextChoice).not.toHaveText(word)
    await nextChoice.click()
    await host.getByRole('textbox', { name: 'Your guess' }).fill(nextWord)
    await host.getByRole('button', { name: 'Guess', exact: true }).click()
    await expect(host.getByRole('heading', { name: 'Draw', exact: true })).toBeVisible({ timeout: 10_000 })
  } finally {
    await close()
  }
})

test('quick play pairs two players for Bingo, locks confirmed boards and calls a number', async ({
  browser,
}) => {
  const { host: x, guest: y, close } = await twoPlayers(browser)
  for (const page of [x, y]) {
    await page.goto('/games/bingo')
    await page.getByRole('button', { name: 'Quick play', exact: true }).click()
    await expect(page).toHaveURL(ROOM_URL)
  }
  expect(x.url()).toBe(y.url())

  for (const page of [x, y]) await page.getByRole('button', { name: 'Confirm board' }).click()
  await expect(x.getByRole('button', { name: 'Confirm board' })).toHaveCount(0)

  const yourTurn = async () =>
    (await x.getByText('Your turn').count()) + (await y.getByText('Your turn').count())
  await expect.poll(yourTurn).toBe(1)
  const caller = (await x.getByText('Your turn').count()) > 0 ? x : y
  const other = caller === x ? y : x
  const number = caller.getByRole('button', { name: /^Call \d+$/ }).first()
  const value = ((await number.getAttribute('aria-label')) ?? '').split(' ')[1]
  await number.click()
  const called = other.getByRole('region', { name: 'Called numbers' })
  await expect(called.getByText(value, { exact: true })).toBeVisible()
  await close()
})

test('penalty shootout resolves a kick from two hidden choices and swaps roles', async ({ browser }) => {
  const { host, guest, close } = await twoPlayers(browser, MOBILE_VIEWPORT)
  await startPrivateMatch(host, guest, 'penalty-shootout')

  await expect(host.getByText('Shooter', { exact: true }).first()).toBeVisible()
  await host.getByRole('button', { name: 'Top left' }).click()
  await expect(host.getByText('Choice locked. Waiting for your opponent.')).toBeVisible()
  await guest.getByRole('button', { name: 'Top right' }).click()

  await expect(host.getByLabel('Kick 1: Goal').first()).toBeVisible()
  await expect(guest.getByLabel('Kick 1: Goal').first()).toBeVisible()
  await expect(guest.getByText('Shooter', { exact: true }).first()).toBeVisible()
  await close()
})

test('Word Ladder completes cooperatively after undo and reconnect', async ({ browser }) => {
  const { host, guest, close } = await twoPlayers(browser, MOBILE_VIEWPORT)
  try {
    await startPrivateMatch(host, guest, 'word-ladder')
    const heading = host.getByRole('heading', { name: /^Reach .* together$/ })
    await expect(heading).toBeVisible()
    const routes: Record<string, string[]> = {
      'Reach WARM together': ['cord', 'card', 'ward', 'warm'],
      'Reach GOAL together': ['food', 'fool', 'cool', 'coal', 'goal'],
      'Reach BELL together': ['poll', 'toll', 'tall', 'ball', 'bell'],
    }
    const route = routes[await heading.innerText()]
    const play = async (page: Page, word: string) => {
      await page.getByLabel('Next word').fill(word)
      await page.getByRole('button', { name: 'Play word' }).click()
    }
    await play(host, route[0])
    await guest.reload()
    await guest.getByRole('button', { name: 'Undo last step' }).click()
    for (const [i, word] of route.entries()) await play(i % 2 === 0 ? host : guest, word)
    for (const page of [host, guest]) {
      await expect(page.getByRole('heading', { name: 'Ladder completed together!' })).toBeVisible()
      await expect(page.getByText(route.length + ' moves together', { exact: true })).toBeVisible()
    }
  } finally {
    await close()
  }
})

test('Number Guessing restores a locked secret and gives a final reply', async ({ browser }) => {
  const { host, guest, close } = await twoPlayers(browser, MOBILE_VIEWPORT)
  try {
    await startPrivateMatch(host, guest, 'number-guessing')
    const submit = async (page: Page, label: string, value: string) => {
      await page.getByLabel(label, { exact: true }).fill(value)
      await page
        .getByRole('button', { name: label === 'Secret' ? 'Lock secret' : 'Guess', exact: true })
        .click()
    }
    await submit(host, 'Secret', '1122')
    await expect(host.getByText('Secret locked. Waiting for your opponent.')).toBeVisible()
    await host.reload()
    await expect(host.getByLabel('Secret', { exact: true })).toBeDisabled()
    await submit(guest, 'Secret', '5824')
    await submit(host, 'Guess', '5129')
    // Mobile shows one guess history at a time; the second tab holds the opponent's guesses.
    await guest.getByRole('tab').nth(1).click()
    await expect(guest.getByLabel(/guessed 5129 · 2 places correct/)).toBeVisible()
    await submit(guest, 'Guess', '1212')
    await submit(host, 'Guess', '5824')
    await expect(guest.getByText('Final reply')).toBeVisible()
    await submit(guest, 'Guess', '1122')
    for (const page of [host, guest])
      await expect(page.getByRole('heading', { name: 'Draw', exact: true })).toBeVisible()
  } finally {
    await close()
  }
})
