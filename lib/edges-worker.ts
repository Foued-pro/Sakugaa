import { describeAll, search } from '@/lib/edges';
import type { Answer, Job } from '@/lib/edges-pool';

/** Calcule à côté de la page, pour ne pas la bloquer. */
const scope = self as unknown as { onmessage: (event: MessageEvent<Job>) => void; postMessage: (answer: Answer) => void };
scope.onmessage = ({ data: { images, framing, ratio, against } }) => {
    const features = describeAll(images, framing, ratio);
    scope.postMessage({ features, found: against && search(against, features) });
};
