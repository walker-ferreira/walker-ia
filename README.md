# WALKER IA

Plataforma de desenvolvimento autônomo multiagente em JavaScript, com Central de Controle local, orquestração de agentes e integração com GitHub.

O WALKER IA recebe comandos em linguagem natural, planeja as etapas, executa ferramentas, roda testes e só envia alterações ao GitHub quando isso é autorizado explicitamente.

## Principais recursos

- Orquestração multiagente para tarefas de desenvolvimento
- Central de Controle local para acompanhar e comandar a execução
- Planejamento, avaliação crítica e replanejamento limitado
- Geração e validação de código, incluindo módulos Luau para Roblox
- Creative AI Studio e ferramentas multimodais
- Browser e Computer Use com controles de segurança
- Full-Stack Engine com templates e scaffold de projetos
- Detecção de hardware e concorrência adaptativa
- Integração com GitHub por branch e Pull Request, somente com autorização

O estado detalhado e as evidências de cada fase ficam em [`WALKER_STATUS.md`](WALKER_STATUS.md).

## Estrutura do projeto

```text
.
├── agents/          # Agentes especializados
├── connectors/      # Conectores com serviços e modelos
├── control_center/  # Servidor e interface da Central de Controle
├── core/            # Orquestrador, configuração, autenticação e núcleo
├── evidence/        # Evidências de execução e validação
├── roblox/          # Recursos e módulos voltados ao Roblox
├── scripts/         # Scripts auxiliares
├── tests/           # Testes automatizados
├── tools/           # Ferramentas executáveis pelos agentes
├── index.js         # Ponto de entrada CLI e servidor
└── package.json     # Metadados e scripts do projeto
```

## Como executar

Pré-requisito: Node.js instalado.

Clone o repositório e entre na pasta do projeto:

```bash
git clone https://github.com/walker-ferreira/walker-ia.git
cd walker-ia
```

Configure as variáveis de ambiente a partir do exemplo, sem compartilhar segredos:

```bash
cp .env.example .env
```

Inicie a Central de Controle:

```bash
npm start
```

Por padrão, ela fica disponível em `http://127.0.0.1:3750`.

Também é possível iniciar somente a Central de Controle com:

```bash
npm run control-center
```

No Windows, o repositório inclui os arquivos `START_WALKER.bat`, `STOP_WALKER.bat`, `REPAIR_WALKER.bat` e `CREATE_SHORTCUT_WALKER.bat`.

## Uso pela CLI

```bash
# Inicia a Central de Controle
node index.js

# Executa um comando localmente, sem enviar ao GitHub
node index.js "seu comando"

# Executa e envia para branch + Pull Request no GitHub
node index.js "seu comando" --push

# Mostra a ajuda
node index.js --help
```

## Testes

```bash
npm test
```

## Segurança

- O servidor escuta apenas em `127.0.0.1` por padrão.
- As rotas `/api` exigem o token local no header `X-Walker-Token`.
- Nenhuma alteração é enviada ao GitHub sem `--push` na CLI ou confirmação na interface.
- Nunca versione o arquivo `.env` nem compartilhe tokens e chaves.

## Licença

MIT, conforme declarado em `package.json`.
