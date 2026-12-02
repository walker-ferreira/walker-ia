# SKY HATCH LEGENDS — Roblox Test Experience

## Target identification

- Roblox Experience / Universe ID: `10778540490`
- Roblox starting Place ID: `77511939551276`
- Creator dashboard: https://create.roblox.com/dashboard/creations/experiences/10778540490/overview
- Intended visibility: **Private** (must be confirmed in Creator Hub)

These identifiers are public resource IDs, **not** credentials.

## Current release state

- User created an experience via Roblox Studio.
- No GitHub-to-Roblox publishing credential has been configured or verified.
- The gameplay source code remains in the development branches (`setup/roblox-rojo-base` and PR #2); it has not been merged into `main`.
- The repository's Rojo mapping currently includes only server/client/shared scripts and **does not define a complete Dragon Haven map**. Publishing a generated place now could overwrite manually created Baseplate/Studio content.
- **Do not claim that the camera script is in Roblox until a Roblox Studio or deploy test confirms it.**

## Next steps

1. Confirm that the experience visibility is **Private** in Creator Hub.
2. Verify a local Rojo build and inspect the assembled place in Roblox Studio. Preserve/export any existing place content before replacing its published version.
3. Create a Roblox Open Cloud API key scoped specifically to this experience/place with the Assets API Read/Write operations required for place publishing. Store in GitHub Actions Secret `ROBLOX_API_KEY` — never commit or paste it into chat.
4. After build and inspection, introduce a **manually triggered, approval-gated** publish workflow that uploads the verified `.rbxlx` or `.rbxl` file to the known Place ID.
5. Confirm the returned upload operation reaches a successful published status; verify the place in Roblox Studio and test access.

Official reference: https://create.roblox.com/docs/pt-br/cloud/guides/usage-place-publishing

## Implementacao existente

- O script `scripts/publish-roblox.ps1` foi adicionado na `main` para upload manual do arquivo .rbxl/.rbxlx ao Place autorizado.
- Exige `ROBLOX_API_KEY`, a confirmacao `CONFIRM_PUBLISH=PUBLICAR-PRIVADO`, um arquivo Place validado e o ID exato.
- Verifica a conclusao da operacao antes de anunciar sucesso.
- O script ainda **nao tem workflow de publicacao**, pois falta um arquivo Place completo inspecionado e um backup da experiencia atual. Nao executar nem disparar automaticamente antes disso.
