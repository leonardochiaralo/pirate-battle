import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { MatchOptions } from '@/game/config/gameplayConfig';
import { OPTION_LIMITS } from '@/game/config/gameplayConfig';
import { captainNameSchema, loadOptions, loadProfile, optionsSchema, saveCaptainName, saveOptions } from '@/storage/preferences';
import { Button, IconButton } from '@/ui/Button';
import { Scene } from '@/ui/Scene';

type NumericField = keyof MatchOptions;
type Errors = Partial<Record<NumericField | 'name', string>>;

interface StepperProps {
  label: string;
  hint: string;
  value: string;
  error: string | undefined;
  limits: { min: number; max: number; step: number };
  inputStep: number;
  onChange: (value: string) => void;
}

function Stepper({ label, hint, value, error, limits, inputStep, onChange }: StepperProps) {
  const id = useId();
  const shift = (direction: number) => {
    const current = Number(value);
    const base = value.trim() === '' || Number.isNaN(current) ? limits.min : current + direction * limits.step;
    onChange(String(Math.min(limits.max, Math.max(limits.min, base))));
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <IconButton icon="minus" label={`Decrease ${label}`} onClick={() => shift(-1)} />
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={limits.min}
          max={limits.max}
          step={inputStep}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint ${id}-error`}
          onChange={(event) => onChange(event.target.value)}
        />
        <span aria-hidden="true">s</span>
        <IconButton icon="plus" label={`Increase ${label}`} onClick={() => shift(1)} />
      </div>
      <small id={`${id}-hint`}>{hint}</small>
      <p id={`${id}-error`} className="field-error" role="alert">{error}</p>
    </div>
  );
}

const toNumber = (value: string): number => (value.trim() === '' ? Number.NaN : Number(value));

export function OptionsPage() {
  const nameId = useId();
  const [form, setForm] = useState(() => {
    const options = loadOptions();
    return { sessionSeconds: String(options.sessionSeconds), spawnSeconds: String(options.spawnSeconds), name: loadProfile().name };
  });
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');

  const change = (field: keyof typeof form) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setStatus('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const options = optionsSchema.safeParse({
      sessionSeconds: toNumber(form.sessionSeconds),
      spawnSeconds: toNumber(form.spawnSeconds),
    });
    const name = captainNameSchema.safeParse(form.name);
    const found: Errors = {};
    for (const issue of options.error?.issues ?? []) found[issue.path[0] as NumericField] ??= issue.message;
    const nameIssue = name.error?.issues[0];
    if (nameIssue) found.name = nameIssue.message;
    setErrors(found);
    if (!options.success || !name.success) {
      setStatus('');
      return;
    }
    const savedOptions = saveOptions(options.data);
    const savedName = saveCaptainName(name.data);
    setStatus(savedOptions && savedName ? 'Options saved. They apply to new matches.' : 'Your browser blocked saving. The options were not stored.');
  };

  const { sessionSeconds, spawnSeconds } = OPTION_LIMITS;
  return (
    <Scene>
      <h1>Options</h1>
      <form noValidate onSubmit={submit} className="options-form">
        <Stepper label="Game session time" hint={`${sessionSeconds.min} to ${sessionSeconds.max} seconds`} limits={sessionSeconds} inputStep={1} value={form.sessionSeconds} error={errors.sessionSeconds} onChange={change('sessionSeconds')} />
        <Stepper label="Enemy spawn time" hint={`${spawnSeconds.min} to ${spawnSeconds.max} seconds, in steps of 0.5`} limits={spawnSeconds} inputStep={0.5} value={form.spawnSeconds} error={errors.spawnSeconds} onChange={change('spawnSeconds')} />
        <div className="field">
          <label htmlFor={nameId}>Captain name</label>
          <input id={nameId} type="text" maxLength={30} autoComplete="off" value={form.name} aria-invalid={Boolean(errors.name)} aria-describedby={`${nameId}-error`} onChange={(event) => change('name')(event.target.value)} />
          <p id={`${nameId}-error`} className="field-error" role="alert">{errors.name}</p>
        </div>
        <p role="status" className="form-status">{status}</p>
        <div className="stack">
          <Button type="submit">Save</Button>
          <Link to="/" className="button button-secondary">Main Menu</Link>
        </div>
      </form>
    </Scene>
  );
}
