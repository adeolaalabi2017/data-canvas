import type { Decimal } from '../values';
import { Choice } from './Choice';

export function DecimalSelect({ value, onChange }: { value: Decimal; onChange(value: Decimal): void }) {
  return (
    <Choice label="Numbers are written like" value={value} onChange={onChange}
      options={[['point', '1,234.56 (point decimals)'], ['comma', '1.234,56 (comma decimals)']]} />
  );
}
