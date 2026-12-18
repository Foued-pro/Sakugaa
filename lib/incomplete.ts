/**
 * Page fabriquée alors que Sakugabooru ne répondait pas : il peut y manquer des clips.
 * lib/sakuga.ts le note ici, et worker.ts ne garde alors cette page qu'une minute.
 * La clé est le contexte de la requête, le même objet des deux côtés.
 */
const shared = globalThis as { sakugaaIncomplete?: WeakSet<object> };
const pages = () => shared.sakugaaIncomplete ??= new WeakSet();

export const keepIncomplete = (context: object) => { pages().add(context); };
export const isIncomplete = (context: object) => pages().has(context);
