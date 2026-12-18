import { solve, type Answer, type Job } from '@/lib/edges-solve';

/** Calcule à côté de la page, pour ne pas la bloquer. */
const scope = self as unknown as { onmessage: (event: MessageEvent<Job>) => void; postMessage: (answer: Answer) => void };
scope.onmessage = ({ data }) => scope.postMessage(solve(data));
