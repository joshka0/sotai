export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

export function deferredResponse() {
  let release: (response: Response) => void = () => { throw new Error('Response promise is not initialized'); };

  const response = new Promise<Response>(resolve => { release = resolve; });

  return { response, release };
}
