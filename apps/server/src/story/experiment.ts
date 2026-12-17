import { AsyncLocalStorage } from 'node:async_hooks';

// Only a playtest runner installs a sink. Requests from the public service have no sink.
type Sink = (event: string, data: unknown) => void;
export const experiment = new AsyncLocalStorage<Sink>();
export function record(event: string, data: unknown) {
  experiment.getStore()?.(event, data);
}
