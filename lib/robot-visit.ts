/**
 * Visite d'un robot : la page ne prépare aucune image pour lui (voir lib/frames.ts).
 * worker.ts le note ici. La clé est le contexte de la requête, le même objet des deux côtés.
 */
const shared = globalThis as { sakugaaRobots?: WeakSet<object> };
const robots = () => shared.sakugaaRobots ??= new WeakSet();

export const markRobot = (context: object) => { robots().add(context); };
export const isRobotVisit = (context: object) => robots().has(context);
