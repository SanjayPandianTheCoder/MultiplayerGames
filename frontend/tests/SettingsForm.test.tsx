import { describe, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsForm } from '../src/components/common/SettingsForm'
import type { SettingOption } from '../src/types'
import { settings } from './fixtures'

const options: SettingOption[] = [
  { key: 'seconds', label: 'Turn duration', values: [10, 15, 20, 30], unit: 'seconds' },
  { key: 'bestOf', label: 'Match format', values: [1, 3, 5] },
  { key: 'suddenDeath', label: 'Sudden death', values: [true, false] },
]

describe('SettingsForm', () => {
  test('renders one control per engine option, with units and booleans', () => {
    render(<SettingsForm options={options} settings={settings} onChange={() => undefined} />)
    const duration = screen.getByLabelText('Turn duration') as HTMLSelectElement
    expect(duration.value).toBe('20')
    expect(screen.getByRole('option', { name: '30 seconds' })).toBeTruthy()
    expect(screen.getByLabelText('Match format')).toBeTruthy()
    expect(screen.getByRole('option', { name: 'On' })).toBeTruthy()
    expect(screen.queryByLabelText('Players')).toBeNull()
  })

  test('reports typed values when a setting changes', async () => {
    const onChange = vi.fn()
    render(<SettingsForm options={options} settings={settings} onChange={onChange} />)
    await userEvent.selectOptions(screen.getByLabelText('Turn duration'), '30')
    expect(onChange).toHaveBeenLastCalledWith({ ...settings, seconds: 30 })
    await userEvent.selectOptions(screen.getByLabelText('Sudden death'), 'false')
    expect(onChange).toHaveBeenLastCalledWith({ ...settings, suddenDeath: false })
  })

  test('adds a player-count selector when several capacities are allowed', async () => {
    const onCapacity = vi.fn()
    render(
      <SettingsForm
        options={[]}
        settings={settings}
        onChange={() => undefined}
        capacity={{ counts: [2, 3, 4], value: 2, onChange: onCapacity }}
      />,
    )
    await userEvent.selectOptions(screen.getByLabelText('Players'), '4')
    expect(onCapacity).toHaveBeenCalledWith(4)
  })
})
