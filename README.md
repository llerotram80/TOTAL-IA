# Total IA 1.1

PWA original de Joan, amb el xat existent i funcions noves.

## Interfície
- Fotos: galeria o càmera, vista prèvia i enviament explícit a la ruta avançada.
- Veu: dictat en català (Web Speech si el navegador ho admet) i lectura de resposta. Si falta reconeixement, usa el dictat del teclat.
- Documents: adjunts de text TXT, MD, CSV, TSV, JSON o LOG; descàrrega de cada resposta com TXT o impressió/desament PDF. PDF, DOCX i XLSX com a entrada encara no tenen lector.
- Internet: busca mitjançant el servidor avançat; si no està desplegat, ofereix un enllaç de cerca externa, sense afirmar que la IA ha consultat la web.

## Activació del servidor avançat (pendent de Cloudflare)
No substitueixis el Worker original ni la memòria KV. Fes una còpia del Worker desplegat, afegeix el contingut del mòdul worker-v2.mjs (sense export default si ja hi ha un export default) i, a l'inici de la funció fetch existent, deriva `if (new URL(request.url).pathname.startsWith('/v2/')) return handleV2(request, env);`. Conserva tota la resta del codi i els bindings.

- GROQ_API_KEY: secret existent (no el posis en fitxers públics).
- TOTAL_IA_TOKEN: secret privat llarg i aleatori; introdueix-lo a Connexió avançada de l'app. No el publiquis.
- BRAVE_SEARCH_API_KEY: clau d'un pla compatible de Brave Search, pendent d'autorització/configuració. Sense clau, el servidor rebutja la cerca explícitament.
- VISION_MODEL / CHAT_MODEL: opcionals; comprova la disponibilitat a Groq.
- L'origen CORS és el de GitHub Pages original. Si uses un domini personalitzat, ajusta ORIGIN abans del desplegament.

La ruta avançada només usa l'historial recent de la sessió; no escriu a KV.
El motor d'IA rep les imatges i el contingut dels fitxers enviats activament, i Brave rep el text de la consulta quan s'activa Internet. No hi ha cap clau al client ni cap enregistrament de veu propi de Total IA.
Prova primer /v2/capabilities i, després, una consulta autenticada, una foto i una cerca; verifica que el xat i KV originals segueixen funcionant.
