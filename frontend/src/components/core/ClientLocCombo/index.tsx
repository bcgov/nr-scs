import { type FC, type ReactNode, useEffect, useRef, useState } from 'react';

import ClientCombo from '@/components/core/ClientCombo';
import type { Client } from '@/services/clients.service';
import { clientLabel, parseTypedClient } from '@/utils/clientSearch';

/** How a client number and location read in the field when no suggestion was picked ("00012345-01"). */
const valueLabel = (clientNumber: string, clientLocnCode: string): string =>
  clientNumber ? [clientNumber, clientLocnCode].filter(Boolean).join('-') : '';

type Props = {
  /** The input's id (kept from the client box it replaces, so labels and tests still find it). */
  id: string;
  titleText: ReactNode;
  clientNumber: string;
  clientLocnCode: string;
  /** A client was picked, typed, or cleared: always both values, as the old Client / Loc pair. */
  onChange: (clientNumber: string, clientLocnCode: string) => void;
  /**
   * The location is fixed (a scaler is always "00"): only that location is suggested, and it is what
   * every change reports.
   */
  fixedLocnCode?: string;
  /** The location for a client number typed without one (the old Loc box's default). */
  defaultLocnCode?: string;
  invalid?: boolean;
  invalidText?: string;
  disabled?: boolean;
  placeholder?: string;
  helperText?: string;
};

/**
 * A client number + location field as one type-ahead ({@link ClientCombo}), in place of the Client and
 * Loc boxes and the Search button that opened the Client Search dialog (ClientLocSearch).
 *
 * <p>Picking a suggestion sets both the number and the location. Typed text that matches no suggestion
 * still counts when it is a client number, optionally with its location ("00012345-01"); other text
 * sets neither. The field shows the picked client's label, or the values it was given ("00012345-01"),
 * and re-reads them whenever the caller changes them itself (a Reset, a Clear, a record re-loaded).
 */
const ClientLocCombo: FC<Props> = ({
  id,
  titleText,
  clientNumber,
  clientLocnCode,
  onChange,
  fixedLocnCode,
  defaultLocnCode = '',
  invalid,
  invalidText,
  disabled,
  placeholder,
  helperText,
}) => {
  const [label, setLabel] = useState(() => valueLabel(clientNumber, clientLocnCode));
  // Remounts the combo when the values change from outside, so its text is re-read from them.
  const [generation, setGeneration] = useState(0);
  // The values this field last reported: anything else arriving in props came from the caller.
  const reported = useRef({ clientNumber, clientLocnCode });

  useEffect(() => {
    if (
      reported.current.clientNumber === clientNumber &&
      reported.current.clientLocnCode === clientLocnCode
    ) {
      return;
    }
    reported.current = { clientNumber, clientLocnCode };
    setLabel(valueLabel(clientNumber, clientLocnCode));
    setGeneration((g) => g + 1);
  }, [clientNumber, clientLocnCode]);

  const report = (nextNumber: string, nextLocnCode: string, nextLabel: string) => {
    reported.current = { clientNumber: nextNumber, clientLocnCode: nextLocnCode };
    setLabel(nextLabel);
    onChange(nextNumber, nextLocnCode);
  };

  const handleTerm = (term: string) => {
    const typed = parseTypedClient(term);
    if (fixedLocnCode !== undefined) {
      // A number typed with some other location is not a client this field can hold.
      const fits = typed && (typed.clientLocnCode === undefined || typed.clientLocnCode === fixedLocnCode);
      report(fits ? typed.clientNumber : '', fixedLocnCode, '');
      return;
    }
    report(typed?.clientNumber ?? '', typed ? (typed.clientLocnCode ?? defaultLocnCode) : '', '');
  };

  const handleSelect = (client: Client | string | null) => {
    // Leaving the field with typed text that matches no suggestion "selects" that text (Carbon's custom
    // value): it is the typed term, not a client.
    // The text shown for the values given (or the client picked) is no change.
    if (typeof client === 'string') {
      if (client.trim() !== label.trim()) {
        handleTerm(client);
      }
      return;
    }
    if (!client) {
      report('', fixedLocnCode ?? '', '');
      return;
    }
    report(client.clientNumber ?? '', fixedLocnCode ?? client.clientLocnCode ?? '', clientLabel(client));
  };

  return (
    <ClientCombo
      key={generation}
      id={id}
      titleText={titleText}
      selectedLabel={label}
      clientLocnCode={fixedLocnCode}
      disabled={disabled}
      placeholder={placeholder}
      helperText={helperText}
      invalid={invalid}
      invalidText={invalidText}
      onSelect={handleSelect}
      onTermChange={handleTerm}
    />
  );
};

export default ClientLocCombo;
