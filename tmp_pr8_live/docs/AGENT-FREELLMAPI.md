# Agente FreeLLMAPI local — Guia

Este workflow propoe codigo Luau em um Pull Request de rascunho, sem executar, integrar ou publicar o jogo.

## Passo a passo

1. Inicie o FreeLLMAPI no notebook (porta 31415) e deixe o GitHub Runner em Listening for Jobs.
2. Em Actions, abra **Agente FreeLLMAPI - Propor codigo Luau** e execute **Run workflow** na branch `main`.
3. Digite uma tarefa curta. O agente le as decisoes do jogo e os arquivos existentes na branch `setup/roblox-rojo-base`.
4. Se a API gerar uma resposta valida, uma branch `agent/sky-hatch-...` e um draft PR serao criados contra a branch de desenvolvimento.
5. Revise os arquivos, teste no Roblox Studio e so entao aprove alteracoes.

## Restricoes

- Apenas acionamento manual pelo dono do repositorio.
- Apenas 1 a 3 arquivos Luau em `src/server`, `src/client` ou `src/shared`.
- Nunca executa os scripts gerados, nunca faz merge ou publica Roblox.
- O codigo-fonte do workflow roda no notebook e tem acesso a permissoes do runner. Nao execute PRs nao confiaveis nesse runner; use uma conta Windows sem privilegios administrativos.
- O workflow precisa do Secret `FREELLMAPI_API_KEY`. Nao envie sua chave no chat.
- Se falhar ao criar PR, em Settings > Actions > General confira se a configuracao permite criacao de Pull Requests por GitHub Actions.
- Ainda nao foi testada uma geracao real pelo modelo. A autenticacao anterior apenas verificou `/v1/models`.
