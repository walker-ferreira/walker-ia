import { BaseAgent } from './base_agent.js';
import { aiConnector } from '../connectors/ai_connector.js';

export class CodeAgent extends BaseAgent {
  constructor() {
    super('CODE_AGENT', 'Desenvolvedor e Modificador de Código');
  }

  async createOrModifyFile({ path, instruction, contextBus }) {
    return this.run(`Criar/Modificar ${path}`, async () => {
      const existing = contextBus.getFile(path);
      let newContent;

      // Use getKey() method instead of non-existent properties
      const hasGeminiKey = Boolean(aiConnector.getKey('gemini'));
      const hasOpenAIKey = Boolean(aiConnector.getKey('openai'));
      const hasAnthropicKey = Boolean(aiConnector.getKey('anthropic'));
      
      if (hasGeminiKey || hasOpenAIKey || hasAnthropicKey) {
        const prompt = `Arquivo: ${path}\nConteúdo Atual:\n${existing || '(Novo Arquivo)'}\n\nInstrução:\n${instruction}\n\nRetorne EXCLUSIVAMENTE o código do arquivo sem formatação adicional.`;
        newContent = await aiConnector.generateText({
          prompt,
          systemPrompt: 'Você é um engenheiro sênior de software full stack. Gere código limpo, tipado e sem bugs.'
        });
      } else {
        // Fallback determinístico
        newContent = existing ? `${existing}\n-- [WALKER IA Modificação: ${instruction}]\n` : `-- [WALKER IA Novo Arquivo: ${path}]\n-- ${instruction}\n`;
      }

      contextBus.setFile(path, newContent);
      return { path, modified: Boolean(existing), summary: `Arquivo ${path} atualizado.` };
    }, contextBus);
  }
}

export const codeAgent = new CodeAgent();
