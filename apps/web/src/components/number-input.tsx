import { TextField } from "@ductmofficial/sen-ui";
import type { ReactNode } from "react";

export interface NumberInputProps {
  readonly label: ReactNode;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error?: ReactNode;
  /** Allow one decimal separator (dot or comma), for loads. */
  readonly decimal?: boolean;
  readonly className?: string;
}

/**
 * A text field for numbers that opens the numeric keypad on phones. It keeps the raw text, so the
 * caller parses and validates it on save. Proposed for Sen UI as a NumberField.
 */
export function NumberInput({
  label,
  value,
  onChange,
  error,
  decimal,
  className,
}: NumberInputProps) {
  return (
    <TextField
      label={label}
      value={value}
      error={error}
      className={className}
      inputMode={decimal ? "decimal" : "numeric"}
      autoComplete="off"
      onChange={(event) => {
        const next = event.target.value;
        if ((decimal ? /^\d*([.,]\d*)?$/ : /^\d*$/).test(next)) onChange(next);
      }}
    />
  );
}

/** Parses digits typed in a {@link NumberInput}; `null` for an empty field. */
export function parseWhole(text: string): number | null {
  return text.trim() === "" ? null : Number.parseInt(text, 10);
}
