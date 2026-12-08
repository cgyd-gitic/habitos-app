// «Comí fuera»: estima kcal y proteína de un plato a partir de una foto o una descripción.
// La foto llega reducida desde el móvil, se envía a Claude y se descarta: no se guarda ni se registra.
import Anthropic from '@anthropic-ai/sdk';
import { cors, json } from '../_shared/admin.ts';
import { userFromRequest } from '../_shared/auth.ts';
import { ESTIMATE_SCHEMA, ESTIMATE_SYSTEM, parseEstimate, parseEstimateRequest } from '../_shared/domain/mealOut.ts';

const client = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const owner = Deno.env.get('OWNER_USER_ID');
  if (owner && owner !== userId) return json({ error: 'forbidden' }, 403);
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'Falta el secreto ANTHROPIC_API_KEY en Supabase.' }, 503);

  const input = parseEstimateRequest(await req.json().catch(() => null));
  if (!input) return json({ error: 'Manda una foto (jpeg, png o webp, máx. ~2 MB) o una descripción de hasta 500 caracteres.' }, 400);
  const content = 'image' in input
    ? [
      { type: 'image' as const, source: { type: 'base64' as const, media_type: input.image.mediaType, data: input.image.data } },
      { type: 'text' as const, text: 'Estima esta comida.' },
    ]
    : [{ type: 'text' as const, text: `Estima esta comida: ${input.text}` }];

  try {
    const msg = await client.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: ESTIMATE_SCHEMA } },
      system: ESTIMATE_SYSTEM,
      messages: [{ role: 'user', content }],
    } as Parameters<typeof client.messages.create>[0]) as Anthropic.Message;
    if (msg.stop_reason === 'refusal') return json({ error: 'Claude no ha podido estimar esta comida.' }, 422);
    if (msg.stop_reason === 'max_tokens') return json({ error: 'La estimación se cortó; prueba otra vez.' }, 502);
    const text = msg.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('');
    let parsed: unknown = null;
    try { parsed = JSON.parse(text); } catch { /* respuesta no válida */ }
    const estimate = parseEstimate(parsed);
    if (!estimate) return json({ error: 'La estimación no salió bien; prueba otra vez o usa la opción rápida.' }, 502);
    return json({ estimate });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'La clave de Anthropic no es válida.' }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Demasiadas peticiones; prueba en un minuto.' }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: `Error de Claude (${e.status}).` }, 502);
    return json({ error: 'No se pudo contactar con Claude.' }, 502);
  }
});
