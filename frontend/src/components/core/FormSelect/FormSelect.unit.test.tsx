import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import FormSelect from './index';

const options = [
  { value: '43', text: 'DCK - Chilliwack' },
  { value: '1826', text: 'DCC - Cariboo-Chilcotin' },
];

const optionTexts = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('option')).map((o) => (o.textContent ?? '').trim());

describe('FormSelect', () => {
  it('draws a "Select…" blank option by default, and a filter\'s own wording when given', () => {
    const { container, rerender } = render(
      <FormSelect id="d" labelText="Reg / Dist" options={options} value="" onChange={vi.fn()} />,
    );
    expect(optionTexts(container)[0]).toBe('Select…');
    expect(container.querySelector('select')!.value).toBe('');

    rerender(
      <FormSelect id="d" labelText="Reg / Dist" options={options} value="" onChange={vi.fn()} placeholder="Any district" />,
    );
    expect(optionTexts(container)[0]).toBe('Any district');

    rerender(<FormSelect id="d" labelText="Reg / Dist" options={options} value="" onChange={vi.fn()} placeholder={null} />);
    expect(optionTexts(container)).toEqual(['DCK - Chilliwack', 'DCC - Cariboo-Chilcotin']);
  });

  it('shows a retired value as a disabled, selected "(no longer available)" option with a warning', () => {
    const { container } = render(
      <FormSelect
        id="d"
        labelText="Reg / Dist"
        options={options}
        value="1834"
        retiredText="Southern Interior Forest Region"
        onChange={vi.fn()}
      />,
    );
    const select = container.querySelector('select')!;
    expect(select.value).toBe('1834');
    const retired = container.querySelector('option[value="1834"]') as HTMLOptionElement;
    expect(retired.textContent?.trim()).toBe('Southern Interior Forest Region (no longer available)');
    expect(retired.disabled).toBe(true);
    expect(screen.getByText('No longer available. Choose a current value.')).toBeTruthy();
  });

  it('labels a retired value with the raw value when no name is given', () => {
    const { container } = render(
      <FormSelect id="d" labelText="Reg / Dist" options={options} value="1834" onChange={vi.fn()} />,
    );
    expect(optionTexts(container)).toContain('1834 (no longer available)');
  });

  it('shows the validation error instead of the warning when invalid', () => {
    render(
      <FormSelect
        id="d"
        labelText="Reg / Dist"
        options={options}
        value="1834"
        onChange={vi.fn()}
        invalid
        invalidText="Reg / Dist is no longer available. Choose a current district."
      />,
    );
    expect(screen.getByText('Reg / Dist is no longer available. Choose a current district.')).toBeTruthy();
    expect(screen.queryByText('No longer available. Choose a current value.')).toBeNull();
  });

  it('does not mark a value retired while its options are still loading', () => {
    const { container } = render(
      <FormSelect id="d" labelText="Reg / Dist" options={[]} value="43" optionsReady={false} onChange={vi.fn()} />,
    );
    const option = container.querySelector('option[value="43"]') as HTMLOptionElement;
    expect(option.textContent?.trim()).toBe('43');
    expect(option.disabled).toBe(false);
    expect(screen.queryByText('No longer available. Choose a current value.')).toBeNull();
  });

  it('a current value has no retired option, and onChange receives the chosen value', () => {
    const onChange = vi.fn();
    const { container } = render(
      <FormSelect id="d" labelText="Reg / Dist" options={options} value="43" onChange={onChange} />,
    );
    expect(optionTexts(container)).toEqual(['Select…', 'DCK - Chilliwack', 'DCC - Cariboo-Chilcotin']);
    fireEvent.change(container.querySelector('select')!, { target: { value: '1826' } });
    expect(onChange).toHaveBeenCalledWith('1826');
  });
});
