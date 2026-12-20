type Level = "info" | "error";

export type Log = (level: Level, msg: string, fields?: Readonly<Record<string, unknown>>) => void;

export const log: Log = (level, msg, fields = {}) => {
  const line = JSON.stringify({ level, time: new Date().toISOString(), msg, ...fields });
  if (level === "error") console.error(line);
  else console.log(line);
};
