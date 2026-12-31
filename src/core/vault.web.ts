import type { Secrets } from "./vault";

/** The web build is a demo preview: nothing is ever stored. */
export type { Secrets };
export const readSecrets = async (): Promise<Secrets | null> => null;
export const writeSecrets = async (_value: Secrets | null): Promise<void> => {};
