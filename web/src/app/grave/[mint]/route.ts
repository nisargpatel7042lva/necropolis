// Shareable grave URL. Blink clients unfurl it through /actions.json;
// people who open it in a browser land on the séance for that token.
export async function GET(req: Request, ctx: RouteContext<'/grave/[mint]'>) {
  const { mint } = await ctx.params;
  return Response.redirect(new URL(`/seance?mint=${encodeURIComponent(mint)}`, req.url), 307);
}
