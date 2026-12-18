// One event stream for every open tab of the live preview (scripts/preview.py --live).
// Each page connects here; a change of the files' signature is passed to all of them.
const ports = new Set();
let last = null;
const stream = new EventSource('/__live');
stream.onmessage = (event) => {
  last = event.data;
  for (const port of ports) port.postMessage(last);
};
onconnect = (event) => {
  const port = event.ports[0];
  ports.add(port);
  if (last !== null) port.postMessage(last);
};
