import { eventBus } from '../core/events.js';

export class RobloxOpenCloudConnector {
  constructor() {
    this.apiKey = process.env.ROBLOX_OPEN_CLOUD_KEY || '';
    this.universeId = process.env.ROBLOX_UNIVERSE_ID || '';
    this.placeId = process.env.ROBLOX_PLACE_ID || '';
    this.apiBase = 'https://apis.roblox.com';
  }

  isConfigured() {
    return Boolean(this.apiKey && this.universeId && this.placeId);
  }

  setCredentials({ apiKey, universeId, placeId }) {
    if (apiKey) this.apiKey = apiKey;
    if (universeId) this.universeId = universeId;
    if (placeId) this.placeId = placeId;
    eventBus.emitEvent('roblox_cloud:credentials_updated', {
      configured: this.isConfigured(),
      universeId: this.universeId,
      placeId: this.placeId
    });
  }

  async publishPlaceBinary(binaryBuffer, { published = false, versionType = 'Saved' } = {}) {
    // REGRA ABSOLUTA: Roblox Studio NUNCA é aberto ou manipulado.
    // A publicação ocorre estritamente via Open Cloud REST API oficial (Assets API).
    if (!this.isConfigured()) {
      return {
        published: false,
        reason: 'Roblox Open Cloud não configurado (ROBLOX_OPEN_CLOUD_KEY, ROBLOX_UNIVERSE_ID ou ROBLOX_PLACE_ID ausente).',
        actionRequired: 'Insira credenciais Roblox Open Cloud para permitir publicação remota direta.'
      };
    }

    const placeId = this.placeId;
    const url = `${this.apiBase}/assets/v1/assets/${placeId}`;

    try {
      const form = new FormData();
      form.append('request', JSON.stringify({ assetId: Number(placeId), assetType: 'Place', published: Boolean(published) }));
      const blob = new Blob([binaryBuffer], { type: published ? 'application/octet-stream' : 'application/octet-stream' });
      form.append('fileContent', blob, 'place.rbxl');

      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'x-api-key': this.apiKey },
        body: form
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Falha no Open Cloud Publish (${res.status}): ${errText.slice(0, 400)}`);
      }

      const op = await res.json();
      const operationId = (op.path || '').split('/').pop();
      if (!operationId) throw new Error('Operation ID não retornado pela API.');

      // Poll until done
      const opUrl = `${this.apiBase}/assets/v1/operations/${operationId}`;
      const deadline = Date.now() + 120_000;
      let final = null;
      while (Date.now() < deadline) {
        const opRes = await fetch(opUrl, { headers: { 'x-api-key': this.apiKey } });
        if (!opRes.ok) {
          const t = await opRes.text();
          throw new Error(`Falha ao consultar operação (${opRes.status}): ${t.slice(0, 200)}`);
        }
        const opData = await opRes.json();
        if (opData.done) { final = opData; break; }
        await new Promise(r => setTimeout(r, 2000));
      }
      if (!final) throw new Error('Timeout aguardando conclusão da publicação.');

      if (final.error) {
        throw new Error(`Publicação falhou: ${JSON.stringify(final.error)}`);
      }

      const result = {
        published: Boolean(final.response?.isPublished),
        saved: true,
        versionNumber: final.response?.revisionId || null,
        placeId: this.placeId,
        universeId: this.universeId,
        operationId,
        timestamp: new Date().toISOString()
      };
      eventBus.emitEvent('roblox_cloud:publish_success', result);
      return result;
    } catch (err) {
      eventBus.emitEvent('roblox_cloud:publish_error', { error: err.message });
      return { published: false, error: err.message, reason: 'Falha durante chamada ao endpoint Roblox Open Cloud.' };
    }
  }

  async getDataStoreEntry(datastoreName, entryKey) {
    if (!this.isConfigured()) {
      return { error: 'Roblox Open Cloud não configurado.' };
    }

    const url = `${this.apiBase}/datastores/v1/universes/${this.universeId}/standard-datastores/datastore/entries/entry?datastoreName=${encodeURIComponent(datastoreName)}&entryKey=${encodeURIComponent(entryKey)}`;
    const res = await fetch(url, {
      headers: { 'x-api-key': this.apiKey }
    });
    if (!res.ok) throw new Error(`DataStore get erro (${res.status})`);
    return await res.json();
  }
}

export const robloxCloud = new RobloxOpenCloudConnector();
