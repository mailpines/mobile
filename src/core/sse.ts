/** Incremental Server-Sent Events parser. Feed it text chunks as they arrive. */
export function sseParser(onEvent: (event: string, data: string) => void) {
  let buffer = "";
  let event = "";
  let data: string[] = [];
  return (chunk: string) => {
    buffer += chunk;
    let end: number;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end).replace(/\r$/, "");
      buffer = buffer.slice(end + 1);
      if (line === "") {
        if (data.length) onEvent(event || "message", data.join("\n"));
        event = "";
        data = [];
      } else if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
  };
}

/** 1s, 2s, 4s … capped at 30s, with jitter so phones don't reconnect in step. */
export function backoff(attempt: number, random = Math.random()): number {
  return Math.min(30000, 1000 * 2 ** Math.min(attempt, 5)) * (0.75 + random * 0.5);
}
