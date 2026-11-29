import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { refreshLogs } from '@/api/queryClient';
import { resetMocks } from '@/mocks/resetMocks';
import { getScenario, isScenarioId, SCENARIOS, setScenario } from '@/mocks/scenarios';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';

export function NetworkScenarios() {
  const queryClient = useQueryClient();
  const selectId = useId();
  const [open, setOpen] = useState(false);
  const [scenario, setCurrent] = useState(getScenario);
  const [status, setStatus] = useState('');

  const choose = (value: string) => {
    if (!isScenarioId(value)) return;
    setScenario(value);
    setCurrent(value);
    setStatus('Scenario applied.');
    void refreshLogs(queryClient);
  };

  const reset = () => {
    void resetMocks(queryClient);
    setCurrent('success');
    setStatus('Initial state restored.');
  };

  return (
    <>
      <button type="button" className="link-button" onClick={() => { setStatus(''); setOpen(true); }}>
        Network scenarios{scenario === 'success' ? '' : `: ${scenario}`}
      </button>
      {open && (
        <Dialog title="Network scenarios" onClose={() => setOpen(false)}>
          <p>Simulate conditions of the ranking and history APIs.</p>
          <div className="field">
            <label htmlFor={selectId}>Scenario</label>
            <select id={selectId} value={scenario} onChange={(event) => choose(event.target.value)}>
              {Object.entries(SCENARIOS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <p role="status" className="form-status">{status}</p>
          <div className="stack">
            <Button variant="secondary" onClick={reset}>Reset Data</Button>
            <Button onClick={() => setOpen(false)}>Close</Button>
          </div>
          <p className="hint">Reset deletes recorded and pending matches, and restores the default scenario.</p>
        </Dialog>
      )}
    </>
  );
}
